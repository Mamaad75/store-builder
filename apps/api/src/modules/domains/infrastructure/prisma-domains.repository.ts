import type { Prisma } from "@prisma/client";
import type { CustomDomainMode, DomainCheckProblem } from "@store-builder/shared/modules/domains/custom-domain";
import { db } from "../../../lib/db.js";
import type { CustomDomainRow, DomainAudit, DomainRepository } from "../application/ports.js";

const customSelect = { id: true, storeId: true, host: true, verifyToken: true, verifiedAt: true, checkedAt: true, checkProblem: true, createdAt: true, dnsMode: true } as const;
const toRow = ({ dnsMode, ...r }: { id: string; storeId: string; host: string; dnsMode: string; verifyToken: string | null; verifiedAt: Date | null; checkedAt: Date | null; checkProblem: string | null; createdAt: Date }): CustomDomainRow => ({
  ...r,
  verifyToken: r.verifyToken ?? "",
  mode: dnsMode === "NAMESERVERS" ? "nameservers" : "records",
  checkProblem: (r.checkProblem as DomainCheckProblem | null) ?? null,
});
const audit = (a: DomainAudit) => ({ storeId: a.storeId, actorId: a.actorId, action: a.action, targetType: "domain", targetId: a.host.slice(0, 64), metadata: { host: a.host } as Prisma.InputJsonValue });
/** Serialises every write that concerns one host (two stores adding the same domain at once). */
const lockHost = (tx: Prisma.TransactionClient, host: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"custom-domain:" + host}, 0))`;

export class PrismaDomainRepository implements DomainRepository {
  async subdomainOf(storeId: string): Promise<string | null> {
    return (await db.domain.findFirst({ where: { storeId, kind: "SUBDOMAIN" }, select: { host: true } }))?.host ?? null;
  }

  async customOf(storeId: string): Promise<CustomDomainRow | null> {
    const r = await db.domain.findFirst({ where: { storeId, kind: "CUSTOM" }, select: customSelect });
    return r ? toRow(r) : null;
  }

  async pendingCustom(createdAfter: Date, limit: number): Promise<CustomDomainRow[]> {
    const rows = await db.domain.findMany({
      where: { kind: "CUSTOM", verifiedAt: null, createdAt: { gt: createdAfter } },
      orderBy: [{ checkedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      take: limit,
      select: customSelect,
    });
    return rows.map(toRow);
  }

  async addCustom(storeId: string, host: string, token: string, mode: CustomDomainMode, staleBefore: Date, a: DomainAudit): Promise<"added" | "taken" | "limit"> {
    try {
      return await db.$transaction(async (tx) => {
        await lockHost(tx, host);
        if (await tx.domain.findFirst({ where: { storeId, kind: "CUSTOM" }, select: { id: true } })) return "limit";
        const other = await tx.domain.findFirst({ where: { kind: "CUSTOM", host }, select: { id: true, storeId: true, verifiedAt: true, createdAt: true } });
        if (other) {
          // A verified domain, or a recent unverified claim, belongs to its store; a stale unverified claim is released.
          if (other.verifiedAt || other.createdAt >= staleBefore) return "taken";
          await tx.domain.delete({ where: { id: other.id } });
          await tx.auditEvent.create({ data: { ...audit({ ...a, storeId: other.storeId, actorId: null, action: "domain.custom_removed" }), metadata: { host, reason: "stale_claim" } } });
        }
        await tx.domain.create({ data: { storeId, kind: "CUSTOM", host, verifyToken: token, dnsMode: mode === "nameservers" ? "NAMESERVERS" : "RECORDS" } });
        await tx.auditEvent.create({ data: audit(a) });
        return "added";
      });
    } catch (e) {
      // The partial unique index (one per store) or the (kind, host) key lost a race: report it like the checks above.
      if ((e as { code?: string }).code === "P2002") return (await this.customOf(storeId)) ? "limit" : "taken";
      throw e;
    }
  }

  async recordCheck(id: string, at: Date, problem: DomainCheckProblem | null, activate: DomainAudit | null): Promise<void> {
    await db.$transaction(async (tx) => {
      await tx.domain.update({ where: { id }, data: { checkedAt: at, checkProblem: problem, ...(activate ? { verifiedAt: at } : {}) } });
      if (activate) await tx.auditEvent.create({ data: audit(activate) });
    });
  }

  async removeCustom(storeId: string, a: Omit<DomainAudit, "host" | "action">): Promise<string | null> {
    return db.$transaction(async (tx) => {
      const row = await tx.domain.findFirst({ where: { storeId, kind: "CUSTOM" }, select: { id: true, host: true } });
      if (!row) return null;
      await tx.domain.delete({ where: { id: row.id } });
      await tx.auditEvent.create({ data: audit({ ...a, action: "domain.custom_removed", host: row.host }) });
      return row.host;
    });
  }

  async lastHolderOf(host: string): Promise<string | null> {
    const e = await db.auditEvent.findFirst({ where: { action: "domain.custom_removed", targetType: "domain", targetId: host.slice(0, 64) }, orderBy: { createdAt: "desc" }, select: { storeId: true, metadata: true } });
    return e && (e.metadata as { host?: string } | null)?.host === host ? e.storeId : null;
  }

  async labelForCustomHost(host: string): Promise<string | null> {
    const rows = await db.$queryRaw<{ label: string }[]>`
      SELECT s."host" AS "label"
      FROM "Domain" c JOIN "Domain" s ON s."storeId" = c."storeId" AND s."kind" = 'SUBDOMAIN'
      WHERE c."kind" = 'CUSTOM' AND c."verifiedAt" IS NOT NULL
        AND (c."host" = ${host} OR (c."dnsMode" = 'NAMESERVERS' AND 'www.' || c."host" = ${host}))`;
    return rows[0]?.label ?? null;
  }

  async customHostForLabel(label: string): Promise<string | null | undefined> {
    const rows = await db.$queryRaw<{ custom: string | null }[]>`
      SELECT c."host" AS "custom"
      FROM "Domain" s LEFT JOIN "Domain" c ON c."storeId" = s."storeId" AND c."kind" = 'CUSTOM' AND c."verifiedAt" IS NOT NULL
      WHERE s."kind" = 'SUBDOMAIN' AND s."host" = ${label}`;
    return rows.length === 0 ? undefined : rows[0]!.custom;
  }
}

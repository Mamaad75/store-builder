import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "../../../lib/db.js";
import type { ChallengeRow, CustomerRepository, CustomerView, OtpRepository } from "../application/ports.js";

// The only files of the customers module that reach the database. Every query is bound to the store id.

const customerSelect = { id: true, storeId: true, phone: true, name: true, authVersion: true, phoneVerifiedAt: true, lastLoginAt: true, createdAt: true } as const;

/**
 * The (store, phone) customer row, created when missing, LOCKED until the transaction ends. One atomic insert-if-missing, so concurrent
 * first sign-ins, registrations and guest orders of one phone never collide on the unique index.
 */
async function lockedCustomer(tx: Prisma.TransactionClient, storeId: string, phone: string) {
  await tx.$executeRaw`INSERT INTO "Customer" (id, "storeId", phone, "updatedAt") VALUES (${randomBytes(12).toString("hex")}, ${storeId}, ${phone}, now())
    ON CONFLICT ("storeId", phone) DO NOTHING`;
  const [row] = await tx.$queryRaw<{ id: string; phoneVerifiedAt: Date | null; passwordHash: string | null }[]>`
    SELECT id, "phoneVerifiedAt", "passwordHash" FROM "Customer" WHERE "storeId" = ${storeId} AND phone = ${phone} FOR UPDATE`;
  if (!row) throw new Error("customer row missing under its lock");
  return row;
}

export class PrismaCustomerRepository implements CustomerRepository {
  async signIn(storeId: string, phone: string, now: Date): Promise<CustomerView> {
    return db.$transaction(async (tx) => {
      // One row per (store, phone) by the unique index; concurrent first sign-ins converge on it.
      // Review 3.3b: decide on a LOCKED row (register takes the same lock), so a password set concurrently cannot survive verification.
      const row = await lockedCustomer(tx, storeId, phone);
      const firstVerification = row.phoneVerifiedAt === null;
      return tx.customer.update({
        where: { id: row.id },
        data: {
          lastLoginAt: now,
          ...(firstVerification ? { phoneVerifiedAt: now } : {}),
          // An unproven password is dropped and its sessions end (phase 3.3b).
          ...(firstVerification && row.passwordHash ? { passwordHash: null, authVersion: { increment: 1 } } : {}),
        },
        select: customerSelect,
      });
    });
  }

  async credentials(storeId: string, phone: string) {
    const r = await db.customer.findUnique({ where: { storeId_phone: { storeId, phone } }, select: { ...customerSelect, passwordHash: true } });
    if (!r) return null;
    const { passwordHash, ...customer } = r;
    return { customer, passwordHash };
  }

  async register(storeId: string, phone: string, name: string, passwordHash: string, now: Date): Promise<CustomerView | "exists"> {
    return db.$transaction(async (tx) => {
      // The same locked row as SMS sign-in: two registrations, or a registration and a verification, are serialised (review 3.3b).
      const row = await lockedCustomer(tx, storeId, phone);
      if (row.passwordHash !== null || row.phoneVerifiedAt !== null) return "exists" as const;
      return tx.customer.update({ where: { id: row.id }, data: { passwordHash, name, lastLoginAt: now }, select: customerSelect });
    });
  }

  async recordLogin(storeId: string, id: string, now: Date): Promise<void> {
    await db.customer.updateMany({ where: { id, storeId }, data: { lastLoginAt: now } });
  }

  find(storeId: string, id: string): Promise<CustomerView | null> {
    return db.customer.findFirst({ where: { id, storeId }, select: customerSelect });
  }

  list(storeId: string, o: { before?: Date; limit: number; search?: { phone?: string; name?: string } }): Promise<CustomerView[]> {
    return db.customer.findMany({
      where: {
        storeId,
        ...(o.before ? { createdAt: { lt: o.before } } : {}),
        ...(o.search?.phone ? { phone: { contains: o.search.phone } } : {}),
        ...(o.search?.name ? { name: { contains: o.search.name, mode: "insensitive" as const } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: o.limit,
      select: customerSelect,
    });
  }

  async bumpAuthVersion(storeId: string, id: string): Promise<void> {
    await db.customer.updateMany({ where: { id, storeId }, data: { authVersion: { increment: 1 } } });
  }
}

export class PrismaOtpRepository implements OtpRepository {
  latest(storeId: string, phone: string): Promise<ChallengeRow | null> {
    return db.otpChallenge.findFirst({
      where: { storeId, phone },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, codeHash: true, attempts: true, createdAt: true, expiresAt: true, consumedAt: true },
    });
  }

  async create(storeId: string, phone: string, codeHash: string, expiresAt: Date): Promise<string> {
    return (await db.otpChallenge.create({ data: { storeId, phone, codeHash, expiresAt }, select: { id: true } })).id;
  }

  async countAttempt(id: string, max: number): Promise<boolean> {
    // Atomic: the condition and the increment are one statement, so parallel guesses cannot pass the limit.
    const r = await db.otpChallenge.updateMany({ where: { id, consumedAt: null, attempts: { lt: max } }, data: { attempts: { increment: 1 } } });
    return r.count === 1;
  }

  async consume(id: string, now: Date): Promise<boolean> {
    return (await db.otpChallenge.updateMany({ where: { id, consumedAt: null }, data: { consumedAt: now } })).count === 1;
  }

  async discard(id: string): Promise<void> {
    await db.otpChallenge.deleteMany({ where: { id } });
  }
}

/** db-cleanup job: challenges that expired more than a day ago (nothing can use them any more). */
export async function purgeExpiredChallenges(now = new Date()): Promise<number> {
  return (await db.otpChallenge.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } } })).count;
}

/**
 * Phase 3.3b, for the orders module inside its own transaction: the store's customer for this phone (created when missing, NOT verified),
 * so a guest order belongs to one customer record per phone. A name is filled in only when the record has none.
 */
export async function customerIdForPhoneInTx(scope: { readonly tx: Prisma.TransactionClient }, storeId: string, phone: string, name: string): Promise<string> {
  // One atomic statement: concurrent guest orders with the same phone converge on one row (a read-then-insert upsert would race).
  const [row] = await scope.tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "Customer" (id, "storeId", phone, name, "updatedAt") VALUES (${randomBytes(12).toString("hex")}, ${storeId}, ${phone}, ${name}, now())
    ON CONFLICT ("storeId", phone) DO UPDATE SET name = COALESCE("Customer".name, EXCLUDED.name)
    RETURNING id`;
  return row!.id;
}

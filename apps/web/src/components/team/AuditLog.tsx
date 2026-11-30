"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { useLocalTable } from "@/components/ui/useLocalTable";
import { getAudit, type AuditEntry } from "@/client/api";
import { date, failText } from "@/components/orders/labels";
import { AUDIT_GROUPS, AUDIT_GROUP_LABELS, auditActionGroup, auditActionLabel, auditDetails, type AuditGroup } from "@store-builder/shared/modules/access/audit-labels";

const PAGE = 50;
const COLUMNS: DataColumn[] = [
  { key: "activity", label: "فعالیت", primary: true },
  { key: "actor", label: "انجام‌دهنده", nowrap: true },
  { key: "time", label: "زمان", nowrap: true },
];
const GROUP_COLOR: Record<AuditGroup, "default" | "primary" | "success" | "info" | "warning" | "secondary" | "error"> = {
  store: "primary",
  catalog: "success",
  orders: "info",
  pages: "secondary",
  team: "warning",
  payments: "info",
  security: "error",
};

/**
 * What happened in the store, newest first: who did what and when (owner and manager). Entries load 50 at a time; the group filter narrows
 * what is already loaded. Only a few short, safe details are shown next to an entry (see shared/modules/access/audit-labels.ts).
 */
export default function AuditLog({ storeId }: { storeId: string }) {
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [group, setGroup] = useState<AuditGroup | "all">("all");

  useEffect(() => {
    let live = true;
    getAudit(storeId)
      .then((r) => {
        if (!live) return;
        setRows(r);
        setMore(r.length === PAGE);
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof Error && e.name === "PermissionDeniedError") setDenied(true);
        else setError(failText(e));
      });
    return () => {
      live = false;
    };
  }, [storeId]);

  async function loadMore() {
    if (!rows?.length) return;
    setLoading(true);
    try {
      const next = await getAudit(storeId, rows[rows.length - 1]!.createdAt);
      const seen = new Set(rows.map((r) => r.id));
      setRows([...rows, ...next.filter((r) => !seen.has(r.id))]);
      setMore(next.length === PAGE);
    } catch (e) {
      setError(failText(e));
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => (rows ? rows.filter((r) => group === "all" || auditActionGroup(r.action) === group) : null), [rows, group]);
  const table = useLocalTable(filtered, (r) => `${auditActionLabel(r.action)} ${r.actorUsername ?? "سیستم"} ${auditDetails(r.metadata).join(" ")}`, 20);
  if (denied) return <Alert severity="info">گزارش فعالیت‌ها فقط برای مالک و مدیر فروشگاه است.</Alert>;

  const tableRows =
    table.pageItems?.map((r) => {
      const g = auditActionGroup(r.action);
      const details = auditDetails(r.metadata);
      return {
        id: r.id,
        testId: "audit-row",
        data: { "data-action": r.action } as Record<`data-${string}`, string>,
        cells: {
          activity: (
            <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              {g && <Chip size="small" variant="outlined" color={GROUP_COLOR[g]} label={AUDIT_GROUP_LABELS[g]} />}
              <span>{auditActionLabel(r.action)}</span>
              {details.map((d, i) => (
                <Typography key={i} component="span" variant="caption" color="text.secondary">{d}</Typography>
              ))}
            </Box>
          ),
          actor: r.actorUsername ? <span dir="ltr">@{r.actorUsername}</span> : "سیستم",
          time: date(r.createdAt),
        },
      };
    }) ?? null;

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      <Box>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 800 }}>گزارش فعالیت‌ها</Typography>
        <Typography color="text.secondary">چه کسی، چه کاری را و چه زمانی انجام داده است. این گزارش را نمی‌توان ویرایش یا حذف کرد.</Typography>
      </Box>
      <DataTable
        ariaLabel="فعالیت‌های فروشگاه"
        columns={COLUMNS}
        rows={tableRows}
        error={error}
        search={{ mode: "local", value: table.query, onChange: table.setQuery, placeholder: "جست‌وجو در فعالیت یا انجام‌دهنده" }}
        toolbar={
          <>
            <TextField select size="small" label="نوع فعالیت" value={group} onChange={(e) => { setGroup(e.target.value as AuditGroup | "all"); table.setPage(1); }} sx={{ minWidth: 180 }}>
              <MenuItem value="all">همه</MenuItem>
              {AUDIT_GROUPS.map((g) => (
                <MenuItem key={g} value={g}>{AUDIT_GROUP_LABELS[g]}</MenuItem>
              ))}
            </TextField>
            {more && (
              <Button variant="outlined" onClick={() => void loadMore()} disabled={loading} sx={{ height: 40 }}>بارگذاری موارد قدیمی‌تر</Button>
            )}
          </>
        }
        summary={rows && rows.length > 0 ? `${rows.length.toLocaleString("fa-IR")} فعالیت بارگذاری شده${more ? "؛ موارد قدیمی‌تر را با «بارگذاری موارد قدیمی‌تر» بیاورید" : ""}` : undefined}
        emptyText={
          <span data-testid="audit-empty">
            {rows?.length === 0 ? "هنوز فعالیتی ثبت نشده است." : "در موارد بارگذاری‌شده فعالیتی از این نوع نیست."}
            {rows && rows.length > 0 && more && " «بارگذاری موارد قدیمی‌تر» را بزنید."}
          </span>
        }
        pagination={{ mode: "pages", page: table.page, pageCount: table.pageCount, onChange: table.setPage }}
      />
    </Box>
  );
}

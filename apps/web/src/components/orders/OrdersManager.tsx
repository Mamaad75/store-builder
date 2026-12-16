"use client";

import { useCallback, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";
import { ORDER_STATUSES, type OrderStatus } from "@store-builder/shared/modules/orders/orders";
import { listOrders, type OrderDto } from "@/client/api";
import { TextLink } from "@/components/NextLinks";
import AppTabs from "@/components/ui/AppTabs";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { useCursorPages } from "@/components/ui/useCursorPages";
import { ORDER_STATUS_LABELS, STATUS_COLOR, date, failText, toman } from "./labels";

const COLUMNS: DataColumn[] = [
  { key: "number", label: "شماره", primary: true, nowrap: true },
  { key: "date", label: "تاریخ", nowrap: true },
  { key: "recipient", label: "گیرنده" },
  { key: "total", label: "مبلغ", nowrap: true },
  { key: "status", label: "وضعیت" },
  { key: "actions", label: "عملیات", align: "end", noMobileLabel: true },
];

/** The store's orders, newest first: status tabs, search, CSV export and real pages (phase 3.4, shared table). */
export default function OrdersManager({ storeId, customerId, initialStatus, initialReview }: { storeId: string; customerId?: string; initialStatus?: OrderStatus; initialReview?: "receipt" }) {
  // M2: ?review=receipt (from the overview) = card-to-card orders whose receipt waits for review; a status tab clears it.
  const [review, setReview] = useState<"receipt" | undefined>(initialReview);
  const [status, setStatus] = useState<OrderStatus | "ALL">(initialReview ? "AWAITING_PAYMENT" : (initialStatus ?? "ALL"));
  const [search, setSearch] = useState("");
  // The CSV export: how far back (the status tab and the submitted search apply too).
  const [exportDays, setExportDays] = useState<"" | "7" | "30" | "90">("");
  const base = `/dashboard/stores/${encodeURIComponent(storeId)}/orders`;

  const fetchPage = useCallback(
    async (before: string | undefined) => {
      const page = await listOrders(storeId, { status: status === "ALL" ? undefined : status, customerId, review, q: search || undefined, before, limit: "30" });
      return { items: page.items, next: page.nextCursor };
    },
    [storeId, status, customerId, review, search],
  );
  const pages = useCursorPages<OrderDto>(fetchPage, JSON.stringify([storeId, status, customerId, review, search]));

  const rows = useMemo(
    () =>
      pages.rows?.map((o) => ({
        id: o.id,
        cells: {
          number: <TextLink href={`${base}/${encodeURIComponent(o.id)}`} sx={{ fontWeight: 700 }}>#{o.number.toLocaleString("fa-IR")}</TextLink>,
          date: date(o.createdAt),
          recipient: o.address.recipientName,
          total: toman(o.total),
          status: <Chip size="small" color={STATUS_COLOR[o.status]} label={ORDER_STATUS_LABELS[o.status]} />,
          actions: (
            <Button size="small" variant="outlined" href={`${base}/${encodeURIComponent(o.id)}`} startIcon={<VisibilityOutlined fontSize="small" />} aria-label={`مدیریت سفارش ${o.number.toLocaleString("fa-IR")}`}>
              مدیریت
            </Button>
          ),
        },
      })) ?? null,
    [pages.rows, base],
  );

  const exportHref = `/api/stores/${encodeURIComponent(storeId)}/orders/export?${new URLSearchParams({ ...(status !== "ALL" ? { status } : {}), ...(search ? { q: search } : {}), ...(exportDays ? { days: exportDays } : {}) }).toString()}`;
  const shown = pages.rows?.length ?? 0;
  return (
    // minmax(0, 1fr): the status tabs and the table scroll inside the column instead of widening the page on phones
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
      <AppTabs
        ariaLabel="وضعیت سفارش"
        value={status}
        onChange={(v) => {
          setReview(undefined);
          setStatus(v);
        }}
        items={[{ value: "ALL" as const, label: "همه" }, ...ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))]}
      />
      {review === "receipt" && (
        <Alert severity="info">
          فقط سفارش‌های کارت‌به‌کارتی که رسیدشان منتظر بررسی شماست. <a href={base}>همهٔ سفارش‌ها</a>
        </Alert>
      )}
      {customerId && (
        <Alert severity="info">
          فقط سفارش‌های یک مشتری نمایش داده می‌شود. <a href={base}>همهٔ سفارش‌ها</a>
        </Alert>
      )}
      <DataTable
        ariaLabel="سفارش‌ها"
        columns={COLUMNS}
        rows={rows}
        error={pages.error ? failText(pages.error) : null}
        search={customerId ? undefined : { mode: "remote", value: search, onSearch: setSearch, placeholder: "جست‌وجو: شمارهٔ سفارش، موبایل یا نام گیرنده" }}
        summary={search ? <span role="status">نتیجهٔ جست‌وجوی «{search}»{pages.rows && !pages.loading ? `: ${shown.toLocaleString("fa-IR")}${pages.hasNext ? "+" : ""} سفارش` : ""}</span> : undefined}
        toolbar={
          customerId ? undefined : (
            <Box data-testid="orders-export" sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              <TextField select size="small" label="بازهٔ خروجی" value={exportDays} onChange={(e) => setExportDays(e.target.value as typeof exportDays)} sx={{ minWidth: 150 }}>
                <MenuItem value="">همهٔ سفارش‌ها</MenuItem>
                <MenuItem value="7">۷ روز اخیر</MenuItem>
                <MenuItem value="30">۳۰ روز اخیر</MenuItem>
                <MenuItem value="90">۹۰ روز اخیر</MenuItem>
              </TextField>
              <Button component="a" variant="outlined" sx={{ height: 40 }} download href={exportHref} startIcon={<FileDownloadOutlined />} title="با وضعیت و جست‌وجوی فعلی؛ شامل نام و موبایل خریداران است.">
                دریافت فایل CSV (برای Excel)
              </Button>
            </Box>
          )
        }
        emptyText={
          <span data-testid="orders-empty">
            {search ? "سفارشی با این جست‌وجو پیدا نشد؛ شماره، بخشی از موبایل یا نام گیرنده را بررسی کنید." : review === "receipt" ? "رسیدی منتظر بررسی نیست." : "سفارشی با این وضعیت نیست."}
          </span>
        }
        pagination={{ mode: "cursor", page: pages.page, hasNext: pages.hasNext, onChange: pages.goTo, loading: pages.loading }}
      />
    </Box>
  );
}

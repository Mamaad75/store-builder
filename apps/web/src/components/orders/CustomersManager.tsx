"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import { formatIranMobile } from "@store-builder/shared/lib/phone";
import { customerStats, listCustomers, type CustomerRow, type CustomerStats } from "@/client/api";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { useCursorPages } from "@/components/ui/useCursorPages";
import { failText, toman } from "./labels";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fa-IR", { dateStyle: "medium" }) : "—");
const PAGE = 50;

const COLUMNS: DataColumn[] = [
  { key: "name", label: "نام", primary: true },
  { key: "phone", label: "موبایل", nowrap: true },
  { key: "orders", label: "سفارش‌ها", nowrap: true },
  { key: "spent", label: "مجموع خرید", nowrap: true },
  { key: "last", label: "آخرین سفارش", nowrap: true },
  { key: "joined", label: "عضویت", nowrap: true },
  { key: "actions", label: "عملیات", align: "end", noMobileLabel: true },
];

/**
 * The store's customers (phase 3.3b): everyone who signed in or ordered (guest orders are attached by phone), newest first, with their
 * order count, spending (not cancelled) and last order. "Verified" = the phone was proven by an SMS code. Search by name or mobile.
 */
export default function CustomersManager({ storeId }: { storeId: string }) {
  const [search, setSearch] = useState("");
  const [stats, setStats] = useState<Map<string, CustomerStats>>(new Map());

  const fetchPage = useCallback(
    async (before: string | undefined) => {
      const items = await listCustomers(storeId, before, search || undefined);
      return { items, next: items.length === PAGE ? items[items.length - 1]!.createdAt : null };
    },
    [storeId, search],
  );
  const pages = useCursorPages<CustomerRow>(fetchPage, JSON.stringify([storeId, search]));

  // Order statistics of the rows on this page (one request per page).
  useEffect(() => {
    const ids = pages.rows?.map((c) => c.id) ?? [];
    if (ids.length === 0) return;
    let live = true;
    customerStats(storeId, ids)
      .then((s) => live && setStats((prev) => new Map([...prev, ...s.map((x) => [x.customerId, x] as const)])))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [storeId, pages.rows]);

  const ordersOf = (id: string) => `/dashboard/stores/${encodeURIComponent(storeId)}/orders?customer=${encodeURIComponent(id)}`;
  const rows = useMemo(
    () =>
      pages.rows?.map((c) => {
        const st = stats.get(c.id);
        return {
          id: c.id,
          cells: {
            name: c.name ?? "—",
            phone: (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span dir="ltr">{formatIranMobile(c.phone)}</span>
                {c.phoneVerifiedAt && <Chip size="small" color="success" variant="outlined" label="تأییدشده" />}
              </span>
            ),
            orders: st?.orders ? <a href={ordersOf(c.id)}>{st.orders.toLocaleString("fa-IR")} سفارش</a> : "—",
            spent: st ? toman(st.spent) : "—",
            last: day(st?.lastOrderAt ?? null),
            joined: day(c.createdAt),
            actions: st?.orders ? (
              <Button size="small" variant="outlined" href={ordersOf(c.id)} startIcon={<ReceiptLongOutlined fontSize="small" />} aria-label={`سفارش‌های ${c.name ?? formatIranMobile(c.phone)}`}>
                سفارش‌ها
              </Button>
            ) : null,
          },
        };
      }) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ordersOf only depends on storeId
    [pages.rows, stats, storeId],
  );

  return (
    <DataTable
      ariaLabel="مشتری‌ها"
      columns={COLUMNS}
      rows={rows}
      error={pages.error ? failText(pages.error) : null}
      search={{ mode: "remote", value: search, onSearch: setSearch, placeholder: "جست‌وجو: نام یا بخشی از موبایل" }}
      summary={search ? <>نتیجهٔ جست‌وجوی «{search}»</> : undefined}
      emptyText={search ? "مشتری‌ای با این نام یا موبایل پیدا نشد." : "هنوز مشتری‌ای ندارید. با اولین سفارش یا ثبت‌نام در فروشگاه، مشتری‌ها اینجا دیده می‌شوند."}
      pagination={{ mode: "cursor", page: pages.page, hasNext: pages.hasNext, onChange: pages.goTo, loading: pages.loading }}
    />
  );
}

"use client";

import Chip from "@mui/material/Chip";
import { listAccounts, type PlatformAccount } from "@/client/platform-api";
import { TextLink } from "@/components/NextLinks";
import { date } from "@/components/orders/labels";
import { color } from "@/theme/tokens";
import { useCallback, useState } from "react";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { useCursorPages } from "@/components/ui/useCursorPages";


const PAGE = 50;

const COLUMNS: DataColumn[] = [
  { key: "username", label: "نام کاربری", primary: true },
  { key: "name", label: "نام" },
  { key: "joined", label: "ثبت‌نام", nowrap: true },
  { key: "stores", label: "فروشگاه‌ها", nowrap: true },
  { key: "role", label: "نقش" },
];

/** Every account, newest first, with a search by username or name (shared table, real pages). */
export default function AccountsList() {
  const [q, setQ] = useState("");
  const fetchPage = useCallback(async (before: string | undefined) => {
    const items = await listAccounts({ q, before });
    return { items, next: items.length === PAGE ? items[items.length - 1]!.createdAt : null };
  }, [q]);
  const pages = useCursorPages<PlatformAccount>(fetchPage, q);
  return (
    <DataTable
      ariaLabel="کاربران"
      columns={COLUMNS}
      rows={
        pages.rows?.map((a) => ({
          id: a.id,
          testId: "account-row",
          cells: {
            username: <TextLink href={`/platform/users/${a.id}`} underline="hover" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}><bdi dir="ltr">{a.username}</bdi></TextLink>,
            name: a.name,
            joined: date(a.createdAt),
            stores: `${a.stores.toLocaleString("fa-IR")} فروشگاه`,
            role: a.isPlatformAdmin ? <Chip size="small" label="سوپرادمین" sx={{ bgcolor: color.superAdmin, color: "#fff" }} /> : "کاربر",
          },
        })) ?? null
      }
      error={pages.error ? "بارگذاری ممکن نشد." : null}
      search={{ mode: "remote", value: q, onSearch: setQ, placeholder: "نام کاربری یا نام" }}
      emptyText="کاربری پیدا نشد."
      pagination={{ mode: "cursor", page: pages.page, hasNext: pages.hasNext, onChange: pages.goTo, loading: pages.loading }}
    />
  );
}

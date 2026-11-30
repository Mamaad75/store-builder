import Typography from "@mui/material/Typography";
import { TextLink } from "@/components/NextLinks";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { getPlatformStores } from "@/gateway/platform";
import StoreSuspension from "@/components/platform/StoreSuspension";

const COLUMNS: DataColumn[] = [
  { key: "name", label: "نام", primary: true },
  { key: "owner", label: "مالک", nowrap: true },
  { key: "status", label: "وضعیت", nowrap: true },
  { key: "subdomain", label: "زیردامنه", nowrap: true },
  { key: "products", label: "محصولات", nowrap: true },
  { key: "created", label: "ساخته‌شده", nowrap: true },
  { key: "suspension", label: "تعلیق پلتفرم" },
  { key: "billing", label: "مالی", noMobileLabel: true },
];

const STATUS: Record<string, string> = { DRAFT: "پیش‌نویس", PUBLISHED: "منتشرشده", UNPUBLISHED: "غیرفعال" };

export default async function PlatformStores({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const rows = await getPlatformStores(typeof before === "string" && before.length <= 40 ? before : undefined);
  const next = rows.length === 50 ? rows[rows.length - 1]!.createdAt : null;
  return (
    <>
      <Typography component="h1" variant="h5" sx={{ fontWeight: 800, mb: 3 }}>
        همه‌ی فروشگاه‌ها
      </Typography>
      <DataTable
        ariaLabel="جدول فروشگاه‌ها"
        columns={COLUMNS}
        rows={rows.map((s) => ({
          id: s.id,
          cells: {
            name: <TextLink href={`/platform/stores/${s.id}`} underline="hover">{s.name}</TextLink>,
            owner: <span dir="ltr">{s.ownerUsername}</span>,
            status: STATUS[s.status] ?? s.status,
            subdomain: <span dir="ltr">{s.subdomain ?? "—"}</span>,
            products: s.products.toLocaleString("fa-IR"),
            created: new Date(s.createdAt).toLocaleDateString("fa-IR"),
            suspension: <StoreSuspension storeId={s.id} storeName={s.name} suspended={s.suspended} />,
            billing: <TextLink href={`/platform/stores/${s.id}/billing`} aria-label={`مالی فروشگاه ${s.name}`}>مالی</TextLink>,
          },
        }))}
        summary="جدیدترین‌ها اول"
        emptyText="فروشگاهی پیدا نشد."
      />
      {(next || before) && (
        <Typography component="nav" aria-label="صفحه‌بندی" sx={{ mt: 2, display: "flex", gap: 2 }}>
          {before && <TextLink href="/platform/stores">جدیدترین‌ها</TextLink>}
          {next && <TextLink href={`/platform/stores?before=${encodeURIComponent(next)}`}>صفحه‌ی بعد</TextLink>}
        </Typography>
      )}
    </>
  );
}

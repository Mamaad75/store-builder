import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteProductButton from "@/components/catalog/DeleteProductButton";
import Notice from "@/components/catalog/Notice";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import StatusButtons from "@/components/catalog/StatusButtons";
import StatusChip from "@/components/catalog/StatusChip";
import QuickEdit from "@/components/catalog/QuickEdit";
import { LinkButton, TextLink } from "@/components/NextLinks";
import { analyzeSpecs } from "@store-builder/shared/lib/product-specs";
import { requireUser } from "@/modules/auth/session";
import { listCategories } from "@/gateway/catalog";
import { productUrl, productsUrl } from "@store-builder/shared/modules/products/list-url";
import { parseProductListParams } from "@store-builder/shared/modules/products/schemas";
import { listProducts } from "@/gateway/catalog";
import { PRODUCT_STATUSES, STATUS_LABEL_FA, type ProductStatus } from "@store-builder/shared/modules/products/status";
import { NotFoundError } from "@store-builder/shared/modules/stores/errors";

export const metadata: Metadata = { title: "محصولات" };

const COLUMNS: DataColumn[] = [
  { key: "name", label: "نام محصول", primary: true },
  { key: "price", label: "قیمت", nowrap: true },
  { key: "stock", label: "موجودی", nowrap: true },
  { key: "category", label: "دسته‌بندی" },
  { key: "status", label: "وضعیت" },
  { key: "actions", label: "عملیات", noMobileLabel: true },
];

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const { storeId } = await params;
  const raw = await searchParams;
  const listParams = parseProductListParams(raw);

  let data, categories;
  try {
    [data, categories] = await Promise.all([listProducts(storeId, listParams), listCategories(storeId)]);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const hasFilters = Boolean(listParams.q || listParams.category || listParams.status);
  const ctx = { ...listParams, page: data.page };
  const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.total, data.page * data.pageSize);

  const rows = data.items.map((p) => ({
    id: p.id,
    testId: "product-row",
    cells: {
      name: (
        <Box sx={{ minWidth: 0 }}>
          <TextLink href={productUrl(storeId, p.id)} underline="hover" sx={{ fontWeight: 700, display: "block", overflowWrap: "anywhere" }}>
            {p.name}
          </TextLink>
          {/* slug is LTR text; "end" (not "right": the RTL plugin mirrors physical left/right) aligns it with the RTL name */}
          <Typography variant="caption" color="text.secondary" dir="ltr" sx={{ display: "block", textAlign: "end", overflowWrap: "anywhere", fontWeight: 400 }}>
            /{p.slug}
          </Typography>
        </Box>
      ),
      price: <QuickEdit storeId={storeId} productId={p.id} productName={p.name} field="price" value={p.price} lockedReason={p._count.variants > 0 ? "از تنوع‌ها" : p._count.priceLinks > 0 ? "متصل به نرخ" : undefined} />,
      stock: (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
          <QuickEdit storeId={storeId} productId={p.id} productName={p.name} field="stockQuantity" value={p.stockQuantity} lockedReason={p._count.variants > 0 ? "جمع تنوع‌ها" : undefined} />
          {p.stockQuantity === 0 && (
            <Chip size="small" color="error" variant="outlined" label="ناموجود" data-testid="out-of-stock" />
          )}
        </Box>
      ),
      category: (
        <Typography component="span" color={p.category ? "text.primary" : "text.secondary"} sx={{ fontSize: "inherit" }}>
          {p.category?.name ?? "بدون دسته"}
        </Typography>
      ),
      status: (
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
          <StatusChip status={p.status as ProductStatus} />
          {!analyzeSpecs(p.specs).ok && <Chip size="small" color="warning" label="مشخصات نامعتبر" data-testid="specs-invalid-chip" />}
        </Box>
      ),
      actions: (
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.25, alignItems: "center", justifyContent: "flex-end" }}>
          <StatusButtons storeId={storeId} productId={p.id} status={p.status as ProductStatus} returnTo="list" listParams={ctx} />
          <LinkButton href={productUrl(storeId, p.id)} size="small">
            ویرایش
          </LinkButton>
          <DeleteProductButton storeId={storeId} productId={p.id} productName={p.name} ctx={ctx} />
        </Stack>
      ),
    },
  }));

  return (
    <Box>
      <Notice code={raw.notice} />
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2 }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          محصولات
        </Typography>
        <Stack direction="row" spacing={1}>
          <LinkButton href={`${productsUrl(storeId)}/import`} variant="outlined">
            ورود از اکسل
          </LinkButton>
          <LinkButton href={`${productsUrl(storeId)}/new`} variant="contained">
            افزودن محصول
          </LinkButton>
        </Stack>
      </Stack>
      <DataTable
        ariaLabel="فهرست محصولات"
        columns={COLUMNS}
        rows={rows}
        search={{ mode: "url", param: "q", placeholder: "جست‌وجو در نام و آدرس" }}
        filters={[
          { param: "category", label: "دسته‌بندی", options: [{ value: "", label: "همه" }, { value: "none", label: "بدون دسته" }, ...categories.map((c) => ({ value: c.id, label: c.name }))] },
          { param: "status", label: "وضعیت", options: [{ value: "", label: "همه" }, ...PRODUCT_STATUSES.map((st) => ({ value: st, label: STATUS_LABEL_FA[st] }))] },
        ]}
        summary={data.total > 0 ? `نمایش ${formatNumberFa(from)} تا ${formatNumberFa(to)} از ${formatNumberFa(data.total)} محصول` : undefined}
        emptyText={hasFilters ? "محصولی با این جست‌وجو یا فیلتر پیدا نشد." : "هنوز محصولی اضافه نکرده‌اید. اولین محصول خود را بسازید."}
        pagination={{ mode: "url", page: data.page, pageCount: data.totalPages }}
      />
    </Box>
  );
}

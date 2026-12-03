"use client";

import { useRef, useState } from "react";
import UploadFileRounded from "@mui/icons-material/UploadFileRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { formatToman } from "@store-builder/shared/lib/money";
import { IMPORT_BATCH_SIZE, ImportFormatError, mapMixinExport, type ImportItemInput, type MappedImport } from "@store-builder/shared/modules/products/import";
import { importProducts, type ProductImportOutcome } from "@/client/api";
import { LinkButton } from "@/components/NextLinks";
import { failText } from "@/components/orders/labels";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { XlsxError, readXlsx } from "@/lib/xlsx";

const fa = (n: number) => n.toLocaleString("fa-IR");

const PREVIEW_COLUMNS: DataColumn[] = [
  { key: "row", label: "ردیف", nowrap: true },
  { key: "name", label: "نام", primary: true },
  { key: "category", label: "دسته" },
  { key: "price", label: "قیمت", nowrap: true },
  { key: "stock", label: "موجودی", nowrap: true },
  { key: "variants", label: "تنوع", nowrap: true },
  { key: "status", label: "وضعیت", nowrap: true },
];
const PROBLEM_COLUMNS: DataColumn[] = [
  { key: "where", label: "برگه / ردیف", nowrap: true },
  { key: "message", label: "مشکل", primary: true },
];
const RESULT_COLUMNS: DataColumn[] = [
  { key: "row", label: "ردیف", nowrap: true },
  { key: "name", label: "نام", primary: true },
  { key: "result", label: "نتیجه", nowrap: true },
  { key: "detail", label: "توضیح" },
];

type Phase = { kind: "idle" } | { kind: "preview"; file: string; mapped: MappedImport } | { kind: "running"; done: number; total: number } | { kind: "finished"; stopped: boolean };

/**
 * Products from a spreadsheet (first format: Mixin's product export). The file is read and mapped in the browser (nothing is uploaded
 * until the merchant confirms the preview), then sent in batches of 20; the API validates every row again and answers per row. A product
 * with the same name is updated (price, before-discount price, stock, variants), so importing the file again keeps prices in sync.
 */
export default function ProductImport({ storeId }: { storeId: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<ProductImportOutcome[]>([]);
  const stop = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    setError(null);
    setOutcomes([]);
    if (!file) return;
    try {
      const sheets = readXlsx(new Uint8Array(await file.arrayBuffer()));
      const mapped = mapMixinExport(sheets);
      if (mapped.items.length === 0) throw new ImportFormatError("هیچ محصولی در فایل پیدا نشد.");
      setPhase({ kind: "preview", file: file.name, mapped });
    } catch (e) {
      setPhase({ kind: "idle" });
      setError(e instanceof XlsxError || e instanceof ImportFormatError ? e.message : "فایل خوانده نشد. یک فایل اکسل (xlsx) خروجی محصولات انتخاب کنید.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function run(items: ImportItemInput[]) {
    stop.current = false;
    setError(null);
    const all: ProductImportOutcome[] = [];
    setOutcomes([]);
    setPhase({ kind: "running", done: 0, total: items.length });
    for (let i = 0; i < items.length; i += IMPORT_BATCH_SIZE) {
      if (stop.current) return setPhase({ kind: "finished", stopped: true });
      const batch = items.slice(i, i + IMPORT_BATCH_SIZE);
      let r: Awaited<ReturnType<typeof importProducts>>;
      try {
        r = await importProducts(storeId, batch);
        all.push(...r.outcomes);
      } catch (e) {
        // the whole batch failed (network, session): report its rows and stop, so nothing is sent twice by accident
        all.push(...batch.map((b) => ({ row: b.row, name: b.name, result: "failed" as const, error: failText(e) })));
        setOutcomes([...all]);
        setError("ارتباط با سرور قطع شد؛ ورود متوقف شد. ردیف‌هایی که وارد شده‌اند در جدول آمده‌اند. با ورود دوباره‌ی همان فایل، محصولات واردشده تکراری نمی‌شوند.");
        return setPhase({ kind: "finished", stopped: true });
      }
      setOutcomes([...all]);
      setPhase({ kind: "running", done: Math.min(items.length, i + batch.length), total: items.length });
      // The store's product limit is reached: the rest would only fail the same way. Stop and say why.
      if (r.outcomes.some((o) => o.result === "failed" && o.limit)) {
        setError("سقف تعداد محصولات فروشگاه (پلن فعلی) پر شد و ورود متوقف شد. برای ورود بقیه، پلن بالاتری بگیرید و همین فایل را دوباره وارد کنید: محصولات واردشده تکراری نمی‌شوند و بقیه ساخته می‌شوند.");
        return setPhase({ kind: "finished", stopped: true });
      }
    }
    setPhase({ kind: "finished", stopped: false });
  }

  const counts = { created: 0, updated: 0, failed: 0, warned: 0 };
  for (const o of outcomes) {
    counts[o.result]++;
    if (o.result !== "failed" && o.warnings.length) counts.warned++;
  }

  return (
    <Stack spacing={2.5} data-testid="product-import">
      <Typography color="text.secondary">
        فایل اکسل خروجی محصولات را انتخاب کنید (فعلاً خروجی «همه محصولات» میکسین). اول پیش‌نمایش نشان داده می‌شود و تا تأیید شما چیزی ذخیره نمی‌شود. محصولی که با همین
        نام در فروشگاه باشد تکراری ساخته نمی‌شود: قیمت، قیمت قبل از تخفیف، موجودی و تنوع‌هایش به‌روز می‌شود.
      </Typography>
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {(phase.kind === "idle" || phase.kind === "preview" || (phase.kind === "finished" && outcomes.length === 0)) && (
        <Box>
          <input
            ref={input}
            id="product-import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          <Button variant={phase.kind === "preview" ? "outlined" : "contained"} startIcon={<UploadFileRounded />} onClick={() => input.current?.click()}>
            {phase.kind === "preview" ? "انتخاب فایل دیگر" : "انتخاب فایل اکسل"}
          </Button>
        </Box>
      )}

      {phase.kind === "preview" && <Preview mapped={phase.mapped} file={phase.file} onImport={() => void run(phase.mapped.items)} />}

      {phase.kind === "running" && (
        <Box role="status" aria-live="polite">
          <Typography sx={{ mb: 1 }}>
            در حال ورود: {fa(phase.done)} از {fa(phase.total)} محصول…
          </Typography>
          <LinearProgress variant="determinate" value={(phase.done / phase.total) * 100} aria-label="پیشرفت ورود محصولات" />
          <Button sx={{ mt: 1.5 }} color="inherit" onClick={() => (stop.current = true)}>
            توقف پس از این بخش
          </Button>
        </Box>
      )}

      {outcomes.length > 0 && (
        <Stack spacing={1.5} data-testid="import-result">
          {phase.kind === "finished" && (
            <Alert severity={counts.failed ? "warning" : "success"} role="status">
              {phase.stopped ? "ورود متوقف شد. " : "ورود تمام شد. "}
              {fa(counts.created)} محصول ساخته شد، {fa(counts.updated)} محصول به‌روز شد{counts.failed ? `، ${fa(counts.failed)} ردیف وارد نشد` : ""}.
              {" "}فایل میکسین عکس ندارد؛ عکس محصولات را از صفحه‌ی هر محصول اضافه کنید.
            </Alert>
          )}
          <DataTable
            ariaLabel="نتیجه‌ی ورود محصولات"
            columns={RESULT_COLUMNS}
            rows={outcomes
              .filter((o) => o.result === "failed" || o.warnings.length > 0)
              .map((o, i) => ({
                id: `${o.row}-${i}`,
                cells: {
                  row: fa(o.row),
                  name: o.name,
                  result: <Chip size="small" color={o.result === "failed" ? "error" : "warning"} label={o.result === "failed" ? "وارد نشد" : o.result === "created" ? "ساخته شد" : "به‌روز شد"} />,
                  detail: o.result === "failed" ? o.error : o.warnings.join(" "),
                },
              }))}
            emptyText="همه‌ی ردیف‌ها بدون مشکل وارد شدند."
          />
          {phase.kind === "finished" && (
            <Stack direction="row" spacing={1}>
              <LinkButton href={`/dashboard/stores/${storeId}/products`} variant="contained">
                مشاهده‌ی محصولات
              </LinkButton>
              <Button
                onClick={() => {
                  setOutcomes([]);
                  setPhase({ kind: "idle" });
                }}
              >
                ورود فایل دیگر
              </Button>
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}

function Preview({ mapped, file, onImport }: { mapped: MappedImport; file: string; onImport: () => void }) {
  const withVariants = mapped.items.filter((i) => i.variants.length > 0).length;
  const variants = mapped.items.reduce((n, i) => n + i.variants.length, 0);
  const categories = new Set(mapped.items.map((i) => i.category).filter(Boolean)).size;
  const discounted = mapped.items.filter((i) => i.compareAtPrice !== null || i.variants.some((v) => v.compareAtPrice !== null)).length;
  return (
    <Stack spacing={2} data-testid="import-preview">
      <Alert severity="info" icon={false}>
        <Typography sx={{ fontWeight: 700, mb: 0.5 }}>
          <bdi>{file}</bdi>: {fa(mapped.items.length)} محصول آماده‌ی ورود
        </Typography>
        {fa(withVariants)} محصول با {fa(variants)} تنوع، {fa(categories)} دسته، {fa(discounted)} محصول با قیمت قبل از تخفیف.
        {mapped.notes.length > 0 && (
          <Box component="ul" sx={{ m: 0, mt: 1, ps: 3 }}>
            {mapped.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </Box>
        )}
      </Alert>
      {mapped.problems.length > 0 && (
        <Box>
          <Typography sx={{ fontWeight: 700, mb: 1 }}>{fa(mapped.problems.length)} مورد وارد نمی‌شود یا تغییر می‌کند</Typography>
          <DataTable
            ariaLabel="مشکلات فایل"
            columns={PROBLEM_COLUMNS}
            rows={mapped.problems.map((p, i) => ({ id: `p${i}`, cells: { where: `${p.sheet} / ${fa(p.row)}`, message: p.message } }))}
            emptyText=""
          />
        </Box>
      )}
      <Box>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>پیش‌نمایش (۱۰ محصول اول)</Typography>
        <DataTable
          ariaLabel="پیش‌نمایش محصولات"
          columns={PREVIEW_COLUMNS}
          rows={mapped.items.slice(0, 10).map((i) => ({
            id: String(i.row),
            cells: {
              row: fa(i.row),
              name: i.name,
              category: i.category ?? "—",
              price: (
                <span>
                  {formatToman(i.variants.length ? Math.min(...i.variants.map((v) => v.price)) : i.price)}
                  {i.compareAtPrice !== null && i.variants.length === 0 && (
                    <Typography component="del" variant="body2" color="text.secondary" sx={{ display: "block" }}>
                      {formatToman(i.compareAtPrice)}
                    </Typography>
                  )}
                </span>
              ),
              stock: fa(i.variants.length ? i.variants.reduce((n, v) => n + v.stockQuantity, 0) : i.stockQuantity),
              variants: i.variants.length ? fa(i.variants.length) : "—",
              status: i.active ? "فعال" : "پیش‌نویس",
            },
          }))}
          emptyText=""
        />
      </Box>
      <Box>
        <Button variant="contained" size="large" onClick={onImport}>
          ورود {fa(mapped.items.length)} محصول
        </Button>
      </Box>
    </Stack>
  );
}

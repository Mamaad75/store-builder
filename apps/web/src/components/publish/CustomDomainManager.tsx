"use client";

import { useEffect, useState } from "react";
import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import LanguageRounded from "@mui/icons-material/LanguageRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { DOMAIN_CHECK_MESSAGES } from "@store-builder/shared/modules/domains/custom-domain";
import { addCustomDomain, checkCustomDomain, getStoreDomain, removeCustomDomain, type StoreDomainState } from "@/client/api";
import { TextLink } from "@/components/NextLinks";
import { date, failText } from "@/components/orders/labels";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { color, radius } from "@/theme/tokens";

/** Second-level zones where `name.co.ir` is itself a registrable ("bare") domain. */
const IR_SECOND_LEVEL = new Set(["co", "ac", "org", "net", "gov", "sch", "id"]);
/** A bare domain (example.ir, example.co.ir) cannot have a CNAME: it needs A records. */
export function isBareDomain(host: string): boolean {
  const l = host.split(".");
  return l.length === 2 || (l.length === 3 && l[2] === "ir" && IR_SECOND_LEVEL.has(l[1]!));
}

const COLUMNS: DataColumn[] = [
  { key: "type", label: "نوع رکورد", nowrap: true, primary: true },
  { key: "name", label: "نام (Host)" },
  { key: "value", label: "مقدار (Value)" },
];

function Copyable({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, maxWidth: "100%" }}>
      <Box component="code" dir="ltr" sx={{ px: 1, py: 0.25, borderRadius: `${radius.xs}px`, bgcolor: color.surfaceMuted, border: `1px solid ${color.border}`, fontSize: 13, overflowWrap: "anywhere" }}>
        {text}
      </Box>
      <Tooltip title={done ? "کپی شد" : "کپی"}>
        <IconButton
          size="small"
          aria-label={`کپی ${text}`}
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setDone(true);
              setTimeout(() => setDone(false), 1500);
            });
          }}
        >
          {done ? <CheckCircleRounded fontSize="inherit" color="success" /> : <ContentCopyRounded fontSize="inherit" />}
        </IconButton>
      </Tooltip>
    </Box>
  );
}

/**
 * D-DOMAINS: the merchant connects their own domain. Pending: the two DNS records to add (ownership TXT + CNAME or A) and a "check now"
 * button; active: the store lives there (its subdomain redirects), with what to do next (eNamad, the gateway's return address).
 */
export default function CustomDomainManager({ storeId }: { storeId: string }) {
  const [s, setS] = useState<StoreDomainState | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/dashboard/stores/${encodeURIComponent(storeId)}`;

  useEffect(() => {
    let live = true;
    getStoreDomain(storeId)
      .then((v) => live && setS(v))
      .catch((e) => live && setError(failText(e)));
    return () => {
      live = false;
    };
  }, [storeId]);

  async function run(fn: () => Promise<StoreDomainState>) {
    setBusy(true);
    setError(null);
    try {
      setS(await fn());
    } catch (e) {
      setError(failText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!s) return error ? <Alert severity="error">{error}</Alert> : <Skeleton variant="rounded" height={180} />;
  const c = s.custom;
  const records = c
    ? [
        { id: "txt", cells: { type: <Chip size="small" label="TXT" />, name: <Copyable text={c.verify.name} />, value: <Copyable text={c.verify.value} /> } },
        isBareDomain(c.host) || !c.routing.cnameTarget
          ? { id: "a", cells: { type: <Chip size="small" label="A" />, name: <Copyable text={c.host} />, value: c.routing.ips.length ? <Stack spacing={0.5}>{c.routing.ips.map((ip) => <Copyable key={ip} text={ip} />)}</Stack> : "نشانی IP سرور (از پشتیبانی بپرسید)" } }
          : { id: "cname", cells: { type: <Chip size="small" label="CNAME" />, name: <Copyable text={c.host} />, value: <Copyable text={c.routing.cnameTarget} /> } },
      ]
    : [];

  return (
    <Stack spacing={2.5} data-testid="custom-domain">
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 1 }}>
          <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: `${radius.md}px`, display: "grid", placeItems: "center", bgcolor: color.primarySoft, color: color.primary }}>
            <LanguageRounded />
          </Box>
          <Box>
            <Typography component="h3" sx={{ fontWeight: 800 }}>
              نشانی فروشگاه
            </Typography>
            <Typography variant="body2" color="text.secondary">
              خریداران فروشگاه را در این نشانی می‌بینند.
            </Typography>
          </Box>
        </Stack>
        <Stack spacing={1} sx={{ mt: 2 }}>
          <Typography>
            زیردامنه‌ی پلتفرم:{" "}
            {s.subdomainHost ? <bdi dir="ltr">{s.subdomainHost}</bdi> : <TextLink href={`${base}/publish`}>هنوز انتخاب نشده (از «انتشار»)</TextLink>}
          </Typography>
          <Typography data-testid="canonical-origin">
            نشانی اصلی:{" "}
            {s.canonicalOrigin ? (
              <TextLink href={s.canonicalOrigin} target="_blank" rel="noopener" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                <bdi dir="ltr">{s.canonicalOrigin}</bdi>
                <OpenInNewRounded sx={{ fontSize: 16 }} />
              </TextLink>
            ) : (
              "—"
            )}
          </Typography>
        </Stack>
      </Paper>

      {!c && (
        <Paper variant="outlined" component="section" aria-labelledby="add-domain-h" sx={{ p: { xs: 2, md: 3 } }}>
          <Typography id="add-domain-h" component="h3" sx={{ fontWeight: 800, mb: 0.5 }}>
            اتصال دامنه‌ی اختصاصی
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            نماد اعتماد الکترونیکی (اینماد) و درگاه پرداخت اینترنتی روی دامنه‌ی خود شما فعال می‌شوند. دامنه را از یک ثبت‌کننده (مثلاً nic.ir برای
            ‎.ir) بخرید و اینجا وارد کنید؛ پس از تأیید، فروشگاه روی آن باز می‌شود و زیردامنه به آن منتقل می‌شود.
          </Typography>
          {!s.subdomainHost && (
            <Alert severity="info" sx={{ mb: 2 }}>
              اول از <TextLink href={`${base}/publish`}>«انتشار»</TextLink> یک زیردامنه برای فروشگاه انتخاب کنید؛ دامنه‌ی اختصاصی به آن اشاره می‌کند.
            </Alert>
          )}
          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) void run(() => addCustomDomain(storeId, draft.trim()));
            }}
            sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "flex-start" }}
          >
            <TextField
              label="دامنه‌ی شما"
              placeholder="shop.example.ir"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={!s.subdomainHost || busy}
              helperText="بدون https:// بنویسید؛ مثلاً www.example.ir یا shop.example.ir"
              sx={{ flex: "1 1 260px", maxWidth: 420 }}
              slotProps={{ htmlInput: { dir: "ltr", maxLength: 253, autoCapitalize: "none", spellCheck: false } }}
            />
            <Button type="submit" variant="contained" disabled={!s.subdomainHost || busy || !draft.trim()} sx={{ height: 56 }}>
              افزودن دامنه
            </Button>
          </Box>
        </Paper>
      )}

      {c && (
        <Paper variant="outlined" component="section" aria-labelledby="domain-h" sx={{ p: { xs: 2, md: 3 } }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 2 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Typography id="domain-h" component="h3" sx={{ fontWeight: 800 }}>
                <bdi dir="ltr">{c.host}</bdi>
              </Typography>
              <Chip size="small" data-testid="domain-status" color={c.status === "active" ? "success" : "warning"} label={c.status === "active" ? "فعال" : "در انتظار تأیید"} />
            </Stack>
            <Stack direction="row" spacing={1}>
              {c.status === "pending" && (
                <Button variant="contained" startIcon={<RefreshRounded />} disabled={busy} onClick={() => void run(() => checkCustomDomain(storeId))}>
                  بررسی رکوردها
                </Button>
              )}
              <Button
                color="error"
                startIcon={<DeleteOutlineRounded />}
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`دامنه‌ی ${c.host} از فروشگاه جدا شود؟ زیردامنه دوباره نشانی اصلی می‌شود.`)) void run(() => removeCustomDomain(storeId));
                }}
              >
                حذف دامنه
              </Button>
            </Stack>
          </Stack>

          {c.status === "active" ? (
            <Stack spacing={1.5}>
              <Alert severity="success">
                فروشگاه روی <bdi dir="ltr">{c.host}</bdi> باز می‌شود و زیردامنه‌ی پلتفرم به آن منتقل می‌شود. گواهی امنیتی (HTTPS) در اولین بازدید خودکار گرفته
                می‌شود.
              </Alert>
              <Typography sx={{ fontWeight: 700 }}>قدم‌های بعدی</Typography>
              <Box component="ol" sx={{ m: 0, ps: 3, display: "grid", gap: 0.75, color: color.textSecondary }}>
                <li>نماد اعتماد الکترونیکی (اینماد) را برای همین دامنه درخواست کنید و کد آن را در «تنظیمات» وارد کنید.</li>
                <li>
                  در پنل درگاه پرداخت، همین دامنه را ثبت کنید. نشانی بازگشت درگاه در <TextLink href={`${base}/payments`}>«روش‌های پرداخت»</TextLink> نوشته شده است.
                </li>
              </Box>
            </Stack>
          ) : (
            <Stack spacing={2}>
              <Typography color="text.secondary">
                در پنل DNS دامنه‌تان (جایی که دامنه را خریده‌اید یا سرویس DNS مثل ابرآروان) این دو رکورد را اضافه کنید، سپس «بررسی رکوردها» را بزنید. دیده شدن
                رکوردها ممکن است از چند دقیقه تا چند ساعت طول بکشد.
              </Typography>
              <DataTable ariaLabel="رکوردهای DNS" columns={COLUMNS} rows={records} emptyText="" />
              {!isBareDomain(c.host) && c.routing.cnameTarget && (
                <Typography variant="body2" color="text.secondary">
                  اگر پنل DNS شما CNAME را برای این نام نمی‌پذیرد، به‌جای آن یک رکورد A با نشانی IP سرور ({c.routing.ips.length ? <bdi dir="ltr">{c.routing.ips.join("، ")}</bdi> : "از پشتیبانی بپرسید"}) بسازید.
                </Typography>
              )}
              {c.problem && (
                <Alert severity="warning" data-testid="domain-problem">
                  {DOMAIN_CHECK_MESSAGES[c.problem]}
                  {c.checkedAt && <> (آخرین بررسی: {date(c.checkedAt)})</>}
                </Alert>
              )}
            </Stack>
          )}
        </Paper>
      )}
    </Stack>
  );
}

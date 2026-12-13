"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { GATEWAY_CREDENTIAL_RE, GATEWAY_LABELS, TOROBPAY_MARKUP_MAX_PERMILLE, TOROBPAY_TEST_TEXT, installmentFee, parseTorobPayCredentials, torobPayCredentialSecret, type Gateway } from "@store-builder/shared/modules/orders/orders";
import { deleteGatewayCredential, getPaymentSettings, setGatewayCredential, setTorobPayMarkup, testTorobPay, type PaymentSettingsView, type TorobPayTest } from "@/client/api";
import { failText } from "./labels";

/** What each gateway calls its credential and where the merchant finds it. */
const CREDENTIAL: Record<Exclude<Gateway, "TOROBPAY">, { label: string; where: string; shape: string; caseSensitive: boolean }> = {
  ZARINPAL: { label: "مرچنت‌کد (۳۶ نویسه)", where: "پنل زرین‌پال، بخش «درگاه‌های پرداخت»", shape: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", caseSensitive: false },
  AQAYEPARDAKHT: { label: "پین درگاه", where: "پنل آقای پرداخت، بخش «درگاه‌های پرداخت»", shape: "حروف انگلیسی و عدد، دست‌کم ۸ نویسه", caseSensitive: true },
};

type GatewayState = PaymentSettingsView["gateways"][number];

/**
 * Phase 3.5 / D35c-1: one card per online gateway. The credential is write-only (stored encrypted, never shown again). The return
 * address's domain must be the domain registered for the merchant's gateway, or the gateway refuses the payment.
 */
export default function PaymentSettings({ storeId }: { storeId: string }) {
  const [view, setView] = useState<PaymentSettingsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => getPaymentSettings(storeId).then(setView).catch((e) => setError(failText(e))), [storeId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return error ? <Alert severity="error">{error}</Alert> : <Typography color="text.secondary">در حال بارگذاری…</Typography>;
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {view.sandbox && <Alert severity="warning">پلتفرم در حالت آزمایشی (سندباکس) است: پرداخت واقعی انجام نمی‌شود.</Alert>}
      {!view.secretsReady && <Alert severity="warning">ذخیره‌ی امن کلیدها روی این سرور پیکربندی نشده است؛ فعلاً ثبت کد درگاه ممکن نیست.</Alert>}
      <Typography variant="body2" color="text.secondary">اگر چند درگاه فعال باشد، خریدار در صفحه‌ی خرید یکی را انتخاب می‌کند.</Typography>
      {view.gateways.map((g) =>
        g.gateway === "TOROBPAY" ? (
          <TorobPayCard key={g.gateway} storeId={storeId} g={g} secretsReady={view.secretsReady} sandbox={view.sandbox} markup={view.torobpayMarkupPermille} onChange={load} />
        ) : (
          <GatewayCard key={g.gateway} storeId={storeId} g={{ ...g, gateway: g.gateway }} secretsReady={view.secretsReady} onChange={load} />
        ),
      )}
    </Box>
  );
}

function GatewayCard({ storeId, g, secretsReady, onChange }: { storeId: string; g: GatewayState & { gateway: Exclude<Gateway, "TOROBPAY"> }; secretsReady: boolean; onChange: () => Promise<unknown> }) {
  const c = CREDENTIAL[g.gateway];
  const name = GATEWAY_LABELS[g.gateway];
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const trimmed = value.trim();
  const valid = GATEWAY_CREDENTIAL_RE[g.gateway].test(trimmed);
  const domain = g.callbackUrl ? new URL(g.callbackUrl).host : null;

  async function act(f: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await f();
      setValue("");
      setDone(ok);
      await onChange();
    } catch (e) {
      setError(failText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, display: "grid", gap: 1.5 }}>
      <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 700 }}>{name}</Typography>
        {g.active ? <Chip size="small" color="success" label="فعال" /> : <Chip size="small" label="غیرفعال" />}
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      {done && <Alert severity="success">{done}</Alert>}
      {!g.platformEnabled && <Alert severity="info">پرداخت با {name} هنوز از طرف پلتفرم فعال نشده است. می‌توانید کد درگاه را از همین حالا ثبت کنید.</Alert>}
      {g.configured && !g.valid && <Alert severity="error">کد ثبت‌شده معتبر نیست ({c.shape}). دوباره واردش کنید.</Alert>}
      <Typography variant="body2" color="text.secondary">
        {g.configured ? "کد درگاه ثبت شده است (برای امنیت نمایش داده نمی‌شود). برای تغییر، مقدار جدید را وارد کنید." : `${c.label} را از ${c.where} کپی کنید.`}
      </Typography>
      <TextField
        label={c.label}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={trimmed.length > 0 && !valid}
        helperText={trimmed.length > 0 && !valid ? `قالب درست: ${c.shape}` : " "}
        slotProps={{ htmlInput: { dir: "ltr", maxLength: 64, autoComplete: "off", spellCheck: false } }}
        size="small"
        disabled={!secretsReady}
      />
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Button variant="contained" disabled={busy || !valid || !secretsReady} onClick={() => act(() => setGatewayCredential(storeId, g.gateway, c.caseSensitive ? trimmed : trimmed.toLowerCase()), "کد درگاه ذخیره شد.")}>ذخیره</Button>
        {g.configured && (
          <Button
            variant="outlined"
            color="error"
            disabled={busy}
            onClick={() => window.confirm(`کد ${name} حذف شود؟ پرداخت با این درگاه خاموش می‌شود.`) && act(() => deleteGatewayCredential(storeId, g.gateway), "کد درگاه حذف شد؛ این درگاه خاموش است.")}
          >
            حذف
          </Button>
        )}
      </Box>
      <Typography variant="body2">
        دامنه‌ی ثبت‌شده‌ی درگاه باید این باشد: {domain ? <Box component="span" dir="ltr" sx={{ fontFamily: "monospace", fontWeight: 700 }}>{domain}</Box> : "فروشگاه هنوز نشانی ندارد."}
      </Typography>
    </Paper>
  );
}

/** Named as Torob Pay's merchant panel names them (its API calls the first two client_id and client_secret). */
const TOROBPAY_FIELDS = [
  { key: "clientId", label: "کد پذیرنده (Client ID)" },
  { key: "clientSecret", label: "کلید (Client Secret)" },
  { key: "username", label: "نام کاربری" },
  { key: "password", label: "رمز عبور" },
] as const;
type TorobPayForm = Record<(typeof TOROBPAY_FIELDS)[number]["key"], string>;
const EMPTY_TOROBPAY: TorobPayForm = { clientId: "", clientSecret: "", username: "", password: "" };

/**
 * Torob Pay (credit / installment purchase): the four values Torob Pay gives the merchant after its contract, stored together as one
 * encrypted secret (write-only, never shown again). Torob Pay has no sandbox: it is never offered while the platform is in sandbox mode.
 */
function TorobPayCard({ storeId, g, secretsReady, sandbox, markup, onChange }: { storeId: string; g: GatewayState; secretsReady: boolean; sandbox: boolean; markup: number; onChange: () => Promise<unknown> }) {
  const name = GATEWAY_LABELS.TOROBPAY;
  const [form, setForm] = useState<TorobPayForm>(EMPTY_TOROBPAY);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const secret = torobPayCredentialSecret(form);
  const valid = parseTorobPayCredentials(secret) !== null;
  const typed = Object.values(form).some((v) => v.trim().length > 0);
  const domain = g.callbackUrl ? new URL(g.callbackUrl).host : null;

  async function act(f: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await f();
      setForm(EMPTY_TOROBPAY);
      setDone(ok);
      await onChange();
    } catch (e) {
      setError(failText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: 2, display: "grid", gap: 1.5 }} data-testid="torobpay-card">
      <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 700 }}>{name}</Typography>
        {g.active ? <Chip size="small" color="success" label="فعال" /> : <Chip size="small" label="غیرفعال" />}
      </Box>
      <Typography variant="body2" color="text.secondary">
        خریدار با اعتبار ترب‌پی خرید می‌کند و مبلغ را قسطی به ترب‌پی می‌پردازد؛ شما مبلغ سفارش را از ترب‌پی می‌گیرید. برای سفارش‌های ۲۰ هزار تا ۱۰۰ میلیون تومان، و فقط وقتی ترب‌پی خرید را برای آن مبلغ مجاز بداند، به خریدار نمایش داده می‌شود.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {done && <Alert severity="success">{done}</Alert>}
      {!g.platformEnabled && <Alert severity="info">پرداخت با ترب‌پی هنوز از طرف پلتفرم فعال نشده است. می‌توانید اطلاعات اتصال را از همین حالا ثبت کنید.</Alert>}
      {sandbox && <Alert severity="info">ترب‌پی محیط آزمایشی ندارد؛ تا وقتی پلتفرم در حالت آزمایشی است به خریداران نمایش داده نمی‌شود.</Alert>}
      {g.configured && !g.valid && <Alert severity="error">اطلاعات ثبت‌شده‌ی ترب‌پی کامل یا معتبر نیست. هر چهار مقدار را دوباره وارد کنید.</Alert>}
      <Typography variant="body2" color="text.secondary">
        {g.configured
          ? "اطلاعات اتصال ثبت شده است (برای امنیت نمایش داده نمی‌شود). برای تغییر، هر چهار مقدار جدید را وارد کنید."
          : "پس از عقد قرارداد با ترب‌پی، این چهار مقدار را در پنل پذیرنده‌ی ترب‌پی می‌بینید: کد پذیرنده، کلید، نام کاربری و رمز عبور. هر کدام را در فیلد هم‌نام وارد کنید."}
      </Typography>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        {TOROBPAY_FIELDS.map((f) => (
          <TextField
            key={f.key}
            label={f.label}
            value={form[f.key]}
            onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))}
            type={f.key === "clientSecret" || f.key === "password" ? "password" : "text"}
            slotProps={{ htmlInput: { dir: "ltr", maxLength: 256, autoComplete: "off", spellCheck: false, "data-testid": `torobpay-${f.key}` } }}
            size="small"
            disabled={!secretsReady}
          />
        ))}
      </Box>
      {typed && !valid && <Typography variant="body2" color="error">هر چهار مقدار لازم است (حروف و نمادهای انگلیسی، بدون فاصله).</Typography>}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Button variant="contained" disabled={busy || !valid || !secretsReady} onClick={() => act(() => setGatewayCredential(storeId, "TOROBPAY", secret), "اطلاعات اتصال ترب‌پی ذخیره شد.")} data-testid="torobpay-save">ذخیره</Button>
        {g.configured && <TorobPayTestButton storeId={storeId} />}
        {g.configured && (
          <Button
            variant="outlined"
            color="error"
            disabled={busy}
            onClick={() => window.confirm("اطلاعات اتصال ترب‌پی حذف شود؟ خرید اقساطی با ترب‌پی خاموش می‌شود.") && act(() => deleteGatewayCredential(storeId, "TOROBPAY"), "اطلاعات ترب‌پی حذف شد؛ این درگاه خاموش است.")}
          >
            حذف
          </Button>
        )}
      </Box>
      <Typography variant="body2">
        نشانی بازگشت خریدار از ترب‌پی (اگر ترب‌پی خواست، همین را اعلام کنید):{" "}
        {g.callbackUrl ? <Box component="span" dir="ltr" sx={{ fontFamily: "monospace", fontWeight: 700, wordBreak: "break-all" }}>{g.callbackUrl}</Box> : domain ?? "فروشگاه هنوز نشانی ندارد."}
      </Typography>
      <MarkupField storeId={storeId} markup={markup} onChange={onChange} />
      <Typography variant="body2" color="text.secondary">
        اگر سفارشی را که با ترب‌پی پرداخت شده لغو کنید، خرید در ترب‌پی هم لغو می‌شود و مبلغ و اقساط به خریدار برمی‌گردد.
      </Typography>
    </Paper>
  );
}

/**
 * Torob Pay installment price: one store-wide percentage added to the items of a credit purchase (not to shipping). Torob's product feed
 * and every other payment method keep the cash price; at checkout the Torob Pay option shows its own amount.
 */
function MarkupField({ storeId, markup, onChange }: { storeId: string; markup: number; onChange: () => Promise<unknown> }) {
  const [value, setValue] = useState(String(markup / 10));
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const normalized = value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٫/]/g, ".").trim();
  const n = Number(normalized);
  const valid = normalized !== "" && /^\d{1,2}(\.\d)?$/.test(normalized) && n >= 0 && n <= TOROBPAY_MARKUP_MAX_PERMILLE / 10;
  const example = installmentFee(1_000_000, 0, Math.round(n * 10));

  async function save() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await setTorobPayMarkup(storeId, n);
      setDone(n === 0 ? "خرید اقساطی با قیمت نقدی انجام می‌شود." : `قیمت خرید اقساطی ${n}٪ بیشتر از قیمت نقدی است.`);
      await onChange();
    } catch (e) {
      setError(failText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box sx={{ display: "grid", gap: 1, borderTop: 1, borderColor: "divider", pt: 1.5 }} data-testid="torobpay-markup">
      <Typography sx={{ fontWeight: 600 }}>قیمت خرید اقساطی</Typography>
      <Typography variant="body2" color="text.secondary">
        اگر بخواهید خرید اقساطی گران‌تر از خرید نقدی باشد، درصد افزایش را وارد کنید (۰ تا ۳۰، با یک رقم اعشار). این درصد فقط روی جمع کالاها (بعد از تخفیف) اعمال می‌شود، نه هزینه‌ی ارسال. ترب و بقیه‌ی روش‌های پرداخت همان قیمت نقدی را می‌بینند؛ خریدار در صفحه‌ی پرداخت، مبلغ ترب‌پی را کنار گزینه‌ی ترب‌پی می‌بیند.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {done && <Alert severity="success">{done}</Alert>}
      <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", flexWrap: "wrap" }}>
        <TextField
          label="درصد افزایش"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          error={!valid}
          helperText={valid ? (n > 0 ? `مثال: کالای ۱٬۰۰۰٬۰۰۰ تومانی با ترب‌پی ${(1_000_000 + example).toLocaleString("fa-IR")} تومان` : "۰ یعنی همان قیمت نقدی") : "عددی بین ۰ و ۳۰ با حداکثر یک رقم اعشار"}
          slotProps={{ htmlInput: { dir: "ltr", inputMode: "decimal", maxLength: 4, "data-testid": "torobpay-markup-input" } }}
          size="small"
          sx={{ maxWidth: 220 }}
        />
        <Button variant="outlined" disabled={busy || !valid || Math.round(n * 10) === markup} onClick={save} data-testid="torobpay-markup-save">
          ذخیره‌ی درصد
        </Button>
      </Box>
    </Box>
  );
}

/** What the eligibility call gave back when it was not a clear yes or no (shown so the merchant can pass it to Torob Pay's support). */
function eligibilityText(r: TorobPayTest): string {
  const e = r.eligibility;
  if (!e) return "جوابی نیامد.";
  const http = e.http !== null ? ` (HTTP ${e.http})` : "";
  if (e.reason === "no_answer") return `ترب‌پی جواب نداد یا مهلت تمام شد${http}.`;
  if (e.reason === "not_json") return `ترب‌پی به‌جای داده، یک صفحه (مثلاً صفحهٔ خطا) برگرداند${http}.`;
  if (e.reason === "unknown_shape") return `قالب جواب با مستندات ترب‌پی نمی‌خواند${http}؛ فیلدهای جواب: ${(e.keys ?? []).join("، ") || "خالی"}.`;
  const why = e.http === 403 ? " دسترسی رد شد؛ معمولاً یعنی IP سرور فروشگاه نزد ترب‌پی ثبت نشده یا حساب پذیرنده برای خرید اعتباری آنلاین فعال نیست. این را از پشتیبانی ترب‌پی بپرسید." : "";
  return `ترب‌پی خطا داد${http}${e.message ? `: «${e.message}»` : ""}.${why}`;
}

/**
 * "Test connection": the saved values are tried against Torob Pay (a token, then whether 100,000 toman may be bought on credit).
 * Nothing is created at Torob Pay; the answer says which value to check.
 */
function TorobPayTestButton({ storeId }: { storeId: string }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<TorobPayTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setError(null);
    setR(null);
    try {
      setR(await testTorobPay(storeId));
    } catch (e) {
      setError(failText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outlined" disabled={busy} onClick={run} data-testid="torobpay-test">
        {busy ? "در حال آزمایش…" : "آزمایش اتصال"}
      </Button>
      {(r || error) && (
        <Box sx={{ flexBasis: "100%" }} data-testid="torobpay-test-result">
          {error && <Alert severity="error">{error}</Alert>}
          {r && (
            <Alert severity={r.result === "ok" ? "success" : "error"} role="status">
              {TOROBPAY_TEST_TEXT[r.result]}
              {r.result === "ok" &&
                (r.eligible === true
                  ? " خرید اقساطی برای یک سفارش ۱۰۰ هزار تومانی مجاز است."
                  : r.eligible === false
                    ? " ولی ترب‌پی خرید اقساطی برای یک سفارش ۱۰۰ هزار تومانی را مجاز ندانست؛ اگر انتظارش را نداشتید با ترب‌پی هماهنگ کنید."
                    : ` ولی پرسش «مجاز بودن خرید» جواب قابل‌فهمی نگرفت: ${eligibilityText(r)}`)}
              {r.code !== null && ` (کد ترب‌پی: ${r.code})`}
            </Alert>
          )}
        </Box>
      )}
    </>
  );
}

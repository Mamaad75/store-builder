"use client";

import { ORDER_SMS_KINDS, ORDER_SMS_LABELS, ORDER_SMS_TOKENS, type OrderSmsKind } from "@store-builder/shared/modules/notifications/order-sms";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { PlatformAdminConflictError, PlatformRateLimitedError } from "@store-builder/shared/modules/platform/errors";
import { RATE_FETCH_FAILURE_FA, RATE_LABEL_FA, type RateCode, type RateFetchFailure } from "@store-builder/shared/modules/pricing/pricing";
import { SecretsUnavailableError } from "@store-builder/shared/modules/secrets/errors";
import { ConflictError, NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { decideRate, enterRate, refreshRates, grantPlatformAdmin, removePlatformSecret, revokePlatformAdmin, setPlatformSecret, updatePlatformSettings } from "@/client/platform-api";
import { transportState } from "@/client/guard";

type Feedback = { ok?: string; error?: string; fieldErrors?: Record<string, string[]> };
const ltr = { htmlInput: { dir: "ltr" as const } };

/** One error-to-message mapping for every form on these pages (nothing technical is shown). */
function feedbackOf(e: unknown): Feedback {
  const t = transportState(e);
  if (t) return t;
  if (e instanceof ValidationError) return { error: "مقدارها را بررسی کنید.", fieldErrors: e.fieldErrors };
  if (e instanceof SecretsUnavailableError) return { error: "کلید اصلی رمزنگاری روی سرور تنظیم نشده است (SECRETS_MASTER_KEYS)؛ ذخیره‌ی کلیدها ممکن نیست." };
  if (e instanceof PlatformAdminConflictError) return { error: e.message };
  if (e instanceof NotFoundError) return { error: "پیدا نشد." };
  if (e instanceof PlatformRateLimitedError) return { error: `کمی صبر کنید؛ ${e.retryAfterSeconds.toLocaleString("fa-IR")} ثانیه‌ی دیگر دوباره امتحان کنید.` };
  if (e instanceof ConflictError) return { error: "این مورد قبلاً بررسی شده است؛ صفحه را تازه کنید." };
  return { error: "ذخیره ممکن نشد. دوباره امتحان کنید." };
}

function useSubmit() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fb, setFb] = useState<Feedback>({});
  const run = (work: () => Promise<unknown>, ok: string) =>
    start(async () => {
      try {
        await work();
        setFb({ ok });
        router.refresh();
      } catch (e) {
        setFb(feedbackOf(e));
      }
    });
  return { pending, fb, run };
}

function Section({ title, description, badge, children }: { title: string; description: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <Card variant="outlined" component="section" aria-label={title}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 800 }}>
            {title}
          </Typography>
          {badge}
        </Stack>
        <Typography sx={{ color: "text.secondary", mb: 2 }}>{description}</Typography>
        {children}
      </CardContent>
    </Card>
  );
}

function Status({ fb }: { fb: Feedback }) {
  if (fb.error) return <Alert severity="error" role="alert">{fb.error}</Alert>;
  if (fb.ok) return <Alert severity="success" role="status">{fb.ok}</Alert>;
  return null;
}

/** A write-only secret: shows whether it is set (and the last 4 characters of long values); the value is never sent back. */
export function SecretField({ name, label, state, disabled }: { name: string; label: string; state: { configured: boolean; hint: string | null }; disabled: boolean }) {
  const { pending, fb, run } = useSubmit();
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await setPlatformSecret(name, value);
      setValue("");
    }, "ذخیره شد.");
  };
  return (
    <Box component="form" onSubmit={submit} noValidate sx={{ mt: 2 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography sx={{ fontWeight: 700 }}>{label}</Typography>
          {state.configured ? <Chip size="small" color="success" label={state.hint ? `تنظیم شده (…${state.hint})` : "تنظیم شده"} /> : <Chip size="small" label="تنظیم نشده" />}
        </Stack>
        <TextField
          type="password"
          autoComplete="off"
          label={state.configured ? "مقدار جدید (جایگزین مقدار فعلی)" : "مقدار"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled || pending}
          error={!!fb.fieldErrors?.value}
          helperText={fb.fieldErrors?.value?.[0] ?? "فقط ذخیره می‌شود؛ هیچ‌جا دوباره نمایش داده نمی‌شود."}
          slotProps={ltr}
        />
        <Stack direction="row" spacing={1}>
          <Button type="submit" variant="contained" disabled={disabled || pending || value.trim() === ""}>
            ذخیره‌ی کلید
          </Button>
          {state.configured && (
            <Button type="button" color="error" disabled={pending} onClick={() => run(() => removePlatformSecret(name), "حذف شد.")}>
              حذف
            </Button>
          )}
        </Stack>
        <Status fb={fb} />
      </Stack>
    </Box>
  );
}

type Secrets = Record<string, { configured: boolean; hint: string | null }>;

type OrderSmsInitial = { enabled: boolean; monthlyCapPerStore: number; templates: Record<OrderSmsKind, string> };

export function SmsSettingsForm({
  initial,
  secrets,
  encryptionReady,
}: {
  initial: { customerOtpEnabled: boolean; otpTemplate: string; orderSms?: OrderSmsInitial };
  secrets: Secrets;
  encryptionReady: boolean;
}) {
  const { pending, fb, run } = useSubmit();
  const [enabled, setEnabled] = useState(initial.customerOtpEnabled);
  const [template, setTemplate] = useState(initial.otpTemplate);
  // Phase 3.6: order SMS live in the same group: saved together, so saving the sign-in part never resets them.
  const os0 = initial.orderSms ?? { enabled: false, monthlyCapPerStore: 500, templates: Object.fromEntries(ORDER_SMS_KINDS.map((k) => [k, ""])) as Record<OrderSmsKind, string> };
  const [orderOn, setOrderOn] = useState(os0.enabled);
  const [cap, setCap] = useState(String(os0.monthlyCapPerStore));
  const [templates, setTemplates] = useState<Record<OrderSmsKind, string>>({ ...os0.templates });
  const keySet = secrets["sms.kavenegar.api_key"]?.configured;
  const ready = keySet && template.trim() !== "";
  return (
    <Section
      title="پنل پیامک (کاوه‌نگار)"
      description="ورود مشتری‌ها با کد یکبارمصرف، و پیامک‌های سفارش (به خریدار و فروشنده). هزینه‌ی پیامک‌ها با حساب کاوه‌نگار پلتفرم است و هر فروشگاه سقف ماهانه دارد. تا وقتی کلید API و نام قالب‌های تأییدشده در پنل کاوه‌نگار ثبت و سوییچ روشن نشود، پیامکی فرستاده نمی‌شود."
      badge={<Chip size="small" color={initial.customerOtpEnabled || os0.enabled ? "success" : "default"} label={initial.customerOtpEnabled || os0.enabled ? "روشن" : "خاموش"} />}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(
            () =>
              updatePlatformSettings("sms", {
                provider: "kavenegar",
                customerOtpEnabled: enabled,
                otpTemplate: template,
                // An empty cap is refused by the server (never read as 0, which would silence every store).
                orderSms: { enabled: orderOn, monthlyCapPerStore: cap.trim() === "" ? -1 : Number(cap), templates },
              }),
            "تنظیمات پیامک ذخیره شد.",
          );
        }}
      >
        <Stack spacing={2}>
          <Typography sx={{ fontWeight: 700 }}>ورود مشتری با کد</Typography>
          <TextField label="نام قالب کد ورود (verify/lookup)" value={template} onChange={(e) => setTemplate(e.target.value)} error={!!fb.fieldErrors?.otpTemplate} helperText={fb.fieldErrors?.otpTemplate?.[0] ?? "همان نامی که در پنل کاوه‌نگار برای قالب کد تأیید ساخته‌اید."} slotProps={ltr} />
          <FormControlLabel control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />} label="ورود مشتری با پیامک فعال باشد" />
          {enabled && !ready && <Alert severity="warning">تا وقتی کلید API و نام قالب ثبت نشود، ورود با پیامک عملاً خاموش می‌ماند.</Alert>}

          <Typography sx={{ fontWeight: 700, pt: 1 }}>پیامک‌های سفارش</Typography>
          <FormControlLabel control={<Switch checked={orderOn} onChange={(e) => setOrderOn(e.target.checked)} />} label="پیامک‌های سفارش برای فروشگاه‌ها فعال باشد" />
          <TextField label="سقف پیامک هر فروشگاه در ماه" value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ""))} error={cap.trim() === "" || !!fb.fieldErrors?.orderSms}
            helperText={fb.fieldErrors?.orderSms?.[0] ?? "جدا برای پیامک‌های خریدار و پیامک‌های فروشنده. پس از رسیدن به سقف، آن پیامک‌ها تا ماه بعد فرستاده نمی‌شود."} slotProps={ltr} size="small" />
          {ORDER_SMS_KINDS.map((k) => (
            <TextField
              key={k}
              label={ORDER_SMS_LABELS[k]}
              value={templates[k]}
              onChange={(e) => setTemplates({ ...templates, [k]: e.target.value })}
              helperText={`نام قالب (خالی = این پیامک خاموش). متغیرها: ${ORDER_SMS_TOKENS[k]}`}
              slotProps={ltr}
              size="small"
            />
          ))}
          {orderOn && !keySet && <Alert severity="warning">کلید API کاوه‌نگار ثبت نشده است؛ پیامک‌های سفارش فرستاده نمی‌شوند.</Alert>}
          <Box>
            <Button type="submit" variant="contained" disabled={pending}>
              ذخیره
            </Button>
          </Box>
          <Status fb={fb} />
        </Stack>
      </Box>
      <SecretField name="sms.kavenegar.api_key" label="کلید API کاوه‌نگار" state={secrets["sms.kavenegar.api_key"]!} disabled={!encryptionReady} />
    </Section>
  );
}

export function PaymentSettingsForm({ initial, secrets, encryptionReady, sandboxAllowed }: { initial: { zarinpalEnabled: boolean; aqayepardakhtEnabled?: boolean; torobpayEnabled?: boolean; sandbox: boolean }; secrets: Secrets; encryptionReady: boolean; sandboxAllowed: boolean }) {
  const { pending, fb, run } = useSubmit();
  const [enabled, setEnabled] = useState(initial.zarinpalEnabled);
  const [aqaye, setAqaye] = useState(initial.aqayepardakhtEnabled ?? false);
  const [torobpay, setTorobpay] = useState(initial.torobpayEnabled ?? false);
  // D-19: in production the switch is off and locked (the server refuses it and ignores any stored value).
  const [sandbox, setSandbox] = useState(sandboxAllowed && initial.sandbox);
  const anyOn = initial.zarinpalEnabled || initial.aqayepardakhtEnabled || initial.torobpayEnabled;
  return (
    <Section
      title="درگاه‌های پرداخت"
      description="پرداخت مشتری‌ها مستقیم به حساب هر فروشنده می‌رود (هر فروشگاه کد درگاه خودش را در «روش‌های پرداخت» فروشگاه وارد می‌کند). اینجا روشن یا خاموش بودن هر درگاه برای همه‌ی فروشگاه‌ها، حالت آزمایشی (sandbox) و مرچنت‌کد خود پلتفرم برای دریافت اشتراک فروشنده‌ها تنظیم می‌شود."
      badge={<Chip size="small" color={anyOn ? "success" : "default"} label={anyOn ? "روشن" : "خاموش"} />}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(() => updatePlatformSettings("payment", { zarinpalEnabled: enabled, aqayepardakhtEnabled: aqaye, torobpayEnabled: torobpay, sandbox }), "تنظیمات پرداخت ذخیره شد.");
        }}
      >
        <Stack spacing={1}>
          <FormControlLabel control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />} label="پرداخت با زرین‌پال برای فروشگاه‌ها فعال باشد" />
          <FormControlLabel control={<Switch checked={aqaye} onChange={(e) => setAqaye(e.target.checked)} />} label="پرداخت با آقای پرداخت برای فروشگاه‌ها فعال باشد" />
          <FormControlLabel control={<Switch checked={torobpay} onChange={(e) => setTorobpay(e.target.checked)} />} label="خرید اقساطی با ترب‌پی برای فروشگاه‌ها فعال باشد (ترب‌پی محیط آزمایشی ندارد)" />
          <FormControlLabel control={<Switch checked={sandbox} disabled={!sandboxAllowed} onChange={(e) => setSandbox(e.target.checked)} />} label="حالت آزمایشی (sandbox): هیچ پولی جابه‌جا نمی‌شود" />
          {!sandboxAllowed && <Typography variant="body2" color="text.secondary">در محیط اصلی (production) حالت آزمایشی پرداخت همیشه خاموش است و قابل روشن کردن نیست.</Typography>}
          <Box>
            <Button type="submit" variant="contained" disabled={pending}>
              ذخیره
            </Button>
          </Box>
          <Status fb={fb} />
        </Stack>
      </Box>
      <SecretField name="payment.zarinpal.merchant_id" label="مرچنت‌کد زرین‌پال پلتفرم" state={secrets["payment.zarinpal.merchant_id"]!} disabled={!encryptionReady} />
    </Section>
  );
}

export function AiSettingsForm({ initial, secrets, encryptionReady }: { initial: { enabled: boolean; provider: "openai_compatible" | "anthropic"; baseUrl: string; model: string }; secrets: Secrets; encryptionReady: boolean }) {
  const { pending, fb, run } = useSubmit();
  const [v, setV] = useState(initial);
  return (
    <Section
      title="هوش مصنوعی"
      description="برای امکانات هوش مصنوعی مراحل بعد (مثل نوشتن توضیح محصول). فعلاً فقط تنظیمات ذخیره می‌شود و هیچ مدلی صدا زده نمی‌شود."
      badge={<Chip size="small" label="مرحله‌ی بعد" />}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(() => updatePlatformSettings("ai", v), "تنظیمات هوش مصنوعی ذخیره شد.");
        }}
      >
        <Stack spacing={2}>
          <TextField select label="سرویس‌دهنده" value={v.provider} onChange={(e) => setV({ ...v, provider: e.target.value as typeof v.provider })}>
            <MenuItem value="openai_compatible">سازگار با OpenAI (مثلاً یک درگاه داخلی)</MenuItem>
            <MenuItem value="anthropic">Anthropic</MenuItem>
          </TextField>
          <TextField label="نشانی API (https؛ خالی = پیش‌فرض سرویس‌دهنده)" value={v.baseUrl} onChange={(e) => setV({ ...v, baseUrl: e.target.value })} error={!!fb.fieldErrors?.baseUrl} helperText={fb.fieldErrors?.baseUrl?.[0]} slotProps={ltr} />
          <TextField label="نام مدل" value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} error={!!fb.fieldErrors?.model} helperText={fb.fieldErrors?.model?.[0]} slotProps={ltr} />
          <FormControlLabel control={<Switch checked={v.enabled} onChange={(e) => setV({ ...v, enabled: e.target.checked })} />} label="فعال (برای مراحل بعد)" />
          <Box>
            <Button type="submit" variant="contained" disabled={pending}>
              ذخیره
            </Button>
          </Box>
          <Status fb={fb} />
        </Stack>
      </Box>
      <SecretField name="ai.api_key" label="کلید API هوش مصنوعی" state={secrets["ai.api_key"]!} disabled={!encryptionReady} />
    </Section>
  );
}

type PilotSettings = { maxOrderTotalToman: number | null; maxStores: number | null; newOrdersPaused: boolean };

/** Pilot exposure limits (ADR 0005 §18 P-3, D-PILOT-CAP): empty = no limit. */
export function PilotSettingsForm({ initial }: { initial: PilotSettings }) {
  const { pending, fb, run } = useSubmit();
  const asText = (n: number | null) => (n === null ? "" : String(n));
  const [order, setOrder] = useState(asText(initial.maxOrderTotalToman));
  const [stores, setStores] = useState(asText(initial.maxStores));
  const [paused, setPaused] = useState(initial.newOrdersPaused);
  const digits = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^\d]/g, "");
  const toValue = (v: string) => (digits(v) === "" ? null : Number(digits(v)));
  const hint = (v: string, unit: string) => (digits(v) === "" ? "خالی = بدون سقف" : `${Number(digits(v)).toLocaleString("fa-IR")} ${unit}`);
  return (
    <Section
      title="محدودیت‌های دوره‌ی آزمایشی (پایلوت)"
      description="سقف مبلغ هر سفارش (برای همه‌ی روش‌های پرداخت، پیش از نگه‌داشتن موجودی بررسی می‌شود) و سقف تعداد کل فروشگاه‌های پلتفرم. خالی گذاشتن یعنی بدون سقف."
      badge={<Chip size="small" color={initial.newOrdersPaused ? "error" : "warning"} label={initial.newOrdersPaused ? "سفارش‌ها متوقف" : "پایلوت"} />}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(() => updatePlatformSettings("pilot", { maxOrderTotalToman: toValue(order), maxStores: toValue(stores), newOrdersPaused: paused }), "محدودیت‌های پایلوت ذخیره شد.");
        }}
      >
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField label="سقف مبلغ هر سفارش (تومان)" value={order} onChange={(e) => setOrder(e.target.value)} error={!!fb.fieldErrors?.maxOrderTotalToman} helperText={fb.fieldErrors?.maxOrderTotalToman?.[0] ?? hint(order, "تومان")} slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }} />
            <TextField label="سقف تعداد فروشگاه‌ها" value={stores} onChange={(e) => setStores(e.target.value)} error={!!fb.fieldErrors?.maxStores} helperText={fb.fieldErrors?.maxStores?.[0] ?? hint(stores, "فروشگاه")} slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }} />
          </Stack>
          <FormControlLabel control={<Switch checked={paused} onChange={(e) => setPaused(e.target.checked)} />} label="توقف همه‌ی سفارش‌های تازه (کلید توقف پایلوت)" />
          {paused && <Alert severity="warning">با ذخیره، هیچ فروشگاهی سفارش تازه نمی‌گیرد؛ حتی سفارش رایگان. سفارش‌های قبلی دست نمی‌خورند.</Alert>}
          <Box>
            <Button type="submit" variant="contained" disabled={pending}>
              ذخیره
            </Button>
          </Box>
          <Status fb={fb} />
        </Stack>
      </Box>
    </Section>
  );
}

type RatesSettings = { provider: "off" | "manual" | "navasan"; maxAgeHours: number; jumpPercent: number; providerUnit: "toman" | "rial"; allowInsecureHttp: boolean };

/** Phase 3.2b: where the dollar and gold rates come from, and the safety thresholds (stale age, jump that needs confirmation). */
export function RatesSettingsForm({ initial, secrets, encryptionReady, lastFetch = null }: { initial: RatesSettings; secrets: Secrets; encryptionReady: boolean; lastFetch?: RateFetchView | null }) {
  const { pending, fb, run } = useSubmit();
  const [v, setV] = useState(initial);
  const num = (k: "maxAgeHours" | "jumpPercent") => (e: { target: { value: string } }) => setV({ ...v, [k]: Number(e.target.value.replace(/[^\d]/g, "") || 0) });
  return (
    <Section
      title="نرخ طلا و دلار"
      description="برای محصولاتی که قیمتشان به دلار یا طلا متصل است. هر ساعت نرخ تازه گرفته و قیمت‌ها دوباره حساب می‌شوند. اگر نرخ کهنه شود قیمت‌ها روی آخرین نرخ معتبر می‌مانند؛ جهش بزرگ‌تر از آستانه فقط با تأیید شما اعمال می‌شود."
      badge={<Chip size="small" color={initial.provider === "off" ? "default" : "success"} label={{ off: "خاموش", manual: "دستی", navasan: "نوسان" }[initial.provider]} />}
    >
      <Box
        component="form"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          run(() => updatePlatformSettings("rates", v), "تنظیمات نرخ ذخیره شد.");
        }}
      >
        <Stack spacing={2}>
          <TextField select label="منبع نرخ" value={v.provider} onChange={(e) => setV({ ...v, provider: e.target.value as RatesSettings["provider"] })}>
            <MenuItem value="off">خاموش</MenuItem>
            <MenuItem value="manual">ورود دستی (در صفحه‌ی نرخ‌ها)</MenuItem>
            <MenuItem value="navasan">نوسان (navasan.tech)، هر ساعت</MenuItem>
          </TextField>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField label="کهنه شدن نرخ بعد از (ساعت)" value={v.maxAgeHours} onChange={num("maxAgeHours")} error={!!fb.fieldErrors?.maxAgeHours} helperText={fb.fieldErrors?.maxAgeHours?.[0] ?? "۱ تا ۴۸"} slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }} />
            <TextField label="آستانه‌ی جهش نیازمند تأیید (٪)" value={v.jumpPercent} onChange={num("jumpPercent")} error={!!fb.fieldErrors?.jumpPercent} helperText={fb.fieldErrors?.jumpPercent?.[0] ?? "۱ تا ۵۰"} slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }} />
            <TextField select label="واحد اعداد سرویس" value={v.providerUnit} onChange={(e) => setV({ ...v, providerUnit: e.target.value as RatesSettings["providerUnit"] })} helperText="قبل از روشن کردن، با یک پاسخ واقعی بررسی کنید.">
              <MenuItem value="toman">تومان</MenuItem>
              <MenuItem value="rial">ریال</MenuItem>
            </TextField>
          </Stack>
          <FormControlLabel control={<Switch checked={v.allowInsecureHttp} onChange={(e) => setV({ ...v, allowInsecureHttp: e.target.checked })} />} label="اجازه‌ی اتصال بدون رمزنگاری (HTTP)" />
          {v.allowInsecureHttp && (
            <Alert severity="warning">
              با HTTP، کلید API نوسان بدون رمزنگاری روی شبکه فرستاده می‌شود و قابل شنود است. فقط اگر سرویس HTTPS را پشتیبانی نمی‌کند و ریسک را می‌پذیرید روشن کنید.
            </Alert>
          )}
          <Box>
            <Button type="submit" variant="contained" disabled={pending}>
              ذخیره
            </Button>
          </Box>
          <Status fb={fb} />
        </Stack>
      </Box>
      <SecretField name="rates.navasan.api_key" label="کلید API نوسان" state={secrets["rates.navasan.api_key"]!} disabled={!encryptionReady} />
      <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}>
        <RateFetchPanel provider={initial.provider} lastFetch={lastFetch} />
      </Box>
    </Section>
  );
}

const CODE_LABEL = { USD: "دلار (هر دلار، تومان)", GOLD18: "طلای ۱۸ عیار (هر گرم، تومان)" } as const;

/** Phase 3.2b: a super admin types a rate; it is applied at once and every linked price follows. */
export function ManualRateForm() {
  const { pending, fb, run } = useSubmit();
  const [code, setCode] = useState<"USD" | "GOLD18">("USD");
  const [rate, setRate] = useState("");
  const digits = rate.replace(/[^\d۰-۹]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!window.confirm(`نرخ ${CODE_LABEL[code]} = ${Number(digits).toLocaleString("fa-IR")} تومان ثبت و همه‌ی قیمت‌های متصل به‌روز شود؟`)) return;
        run(async () => {
          await enterRate(code, Number(digits));
          setRate("");
        }, "نرخ ثبت شد و قیمت‌ها به‌روز شدند.");
      }}
    >
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "flex-start" } }}>
        <TextField select label="مبنا" value={code} onChange={(e) => setCode(e.target.value as "USD" | "GOLD18")} sx={{ minWidth: 220 }}>
          <MenuItem value="USD">{CODE_LABEL.USD}</MenuItem>
          <MenuItem value="GOLD18">{CODE_LABEL.GOLD18}</MenuItem>
        </TextField>
        <TextField label="نرخ (تومان)" value={rate} onChange={(e) => setRate(e.target.value)} error={!!fb.fieldErrors?.rateToman} helperText={fb.fieldErrors?.rateToman?.[0] ?? (digits ? `${Number(digits).toLocaleString("fa-IR")} تومان` : " ")} slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }} />
        <Button type="submit" variant="contained" disabled={pending || digits === ""} sx={{ minHeight: 56 }}>
          ثبت نرخ
        </Button>
      </Stack>
      <Box sx={{ mt: 1 }}>
        <Status fb={fb} />
      </Box>
    </Box>
  );
}

/** Confirm or reject a rate the hourly job held (a jump above the threshold, or the first automatic rate). */
export function RateDecision({ id, label }: { id: string; label: string }) {
  const { pending, fb, run } = useSubmit();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Button size="small" variant="contained" disabled={pending} onClick={() => window.confirm(`${label} اعمال و همه‌ی قیمت‌های متصل به‌روز شود؟`) && run(() => decideRate(id, "confirm"), "اعمال شد.")}>
        تأیید و اعمال
      </Button>
      <Button size="small" color="error" disabled={pending} onClick={() => run(() => decideRate(id, "reject"), "رد شد.")}>
        رد
      </Button>
      {fb.error && <Typography role="alert" sx={{ color: "error.main", fontSize: 13 }}>{fb.error}</Typography>}
    </Stack>
  );
}

export function GrantAdminForm() {
  const { pending, fb, run } = useSubmit();
  const [username, setUsername] = useState("");
  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        run(async () => {
          await grantPlatformAdmin(username);
          setUsername("");
        }, "مدیر جدید اضافه شد.");
      }}
    >
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "flex-start" } }}>
        <TextField label="نام کاربری یک حساب موجود" value={username} onChange={(e) => setUsername(e.target.value)} error={!!fb.fieldErrors?.username} helperText={fb.fieldErrors?.username?.[0]} slotProps={ltr} />
        <Button type="submit" variant="contained" disabled={pending || username.trim() === ""} sx={{ minHeight: 56 }}>
          افزودن مدیر
        </Button>
      </Stack>
      <Box sx={{ mt: 1 }}>
        <Status fb={fb} />
      </Box>
    </Box>
  );
}

export function RevokeAdminButton({ userId, username, self }: { userId: string; username: string; self: boolean }) {
  const { pending, fb, run } = useSubmit();
  if (self) return <Chip size="small" label="شما" />;
  return (
    <>
      <Button size="small" color="error" disabled={pending} onClick={() => window.confirm(`دسترسی مدیر «${username}» حذف شود؟`) && run(() => revokePlatformAdmin(userId), "حذف شد.")}>
        حذف دسترسی
      </Button>
      {fb.error && <Typography role="alert" sx={{ color: "error.main", fontSize: 13 }}>{fb.error}</Typography>}
    </>
  );
}

/** The last fetch from the rates provider (as the API answers it: dates are ISO strings). */
export interface RateFetchView {
  attemptedAt: string;
  ok: boolean;
  reason: RateFetchFailure | null;
  trigger: "schedule" | "manual";
  fetched: RateCode[];
  applied: RateCode[];
  held: RateCode[];
  rejected: RateCode[];
}

const codes = (list: RateCode[]) => list.map((c) => RATE_LABEL_FA[c]).join("، ");

/**
 * When the rates were last fetched from the provider and how it went (a fixed reason on failure, never the provider's text), and a
 * "fetch now" button: the hourly job's work on demand (the first rate and big jumps still wait for confirmation).
 */
export function RateFetchPanel({ provider, lastFetch }: { provider: "off" | "manual" | "navasan"; lastFetch: RateFetchView | null }) {
  const { pending, fb, run } = useSubmit();
  const automatic = provider === "navasan";
  const at = lastFetch ? new Date(lastFetch.attemptedAt).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }) : null;
  return (
    <Box sx={{ display: "grid", gap: 1 }} data-testid="rate-fetch-panel">
      <Typography sx={{ fontWeight: 700 }}>آخرین دریافت از سرویس</Typography>
      {!automatic ? (
        <Typography sx={{ color: "text.secondary" }}>منبع نرخ خودکار نیست ({provider === "off" ? "خاموش" : "ورود دستی"})؛ چیزی از سرویس دریافت نمی‌شود.</Typography>
      ) : !lastFetch ? (
        <Alert severity="info">هنوز هیچ دریافتی انجام نشده است. دریافت خودکار ساعتی یک بار است؛ برای امتحان همین حالا، دکمه‌ی زیر را بزنید.</Alert>
      ) : lastFetch.ok ? (
        <Alert severity="success" role="status">
          {at} ({lastFetch.trigger === "manual" ? "دستی" : "خودکار"}): نرخ {codes(lastFetch.fetched)} دریافت شد.
          {lastFetch.applied.length > 0 && ` اعمال شد: ${codes(lastFetch.applied)}.`}
          {lastFetch.held.length > 0 && ` منتظر تأیید شما: ${codes(lastFetch.held)}.`}
          {lastFetch.rejected.length > 0 && ` رد شد (عدد نامعقول؛ واحد سرویس را بررسی کنید): ${codes(lastFetch.rejected)}.`}
        </Alert>
      ) : (
        <Alert severity="error" role="status">
          {at} ({lastFetch.trigger === "manual" ? "دستی" : "خودکار"}): دریافت ناموفق بود. {RATE_FETCH_FAILURE_FA[lastFetch.reason ?? "unknown"]}
        </Alert>
      )}
      {automatic && (
        <Box>
          <Button variant="outlined" disabled={pending} onClick={() => run(refreshRates, "دریافت انجام شد؛ نتیجه در بالا آمده است.")} data-testid="rate-fetch-now">
            {pending ? "در حال دریافت…" : "دریافت نرخ همین الان"}
          </Button>
        </Box>
      )}
      <Status fb={fb} />
    </Box>
  );
}

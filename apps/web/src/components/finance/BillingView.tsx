"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DataTable, { type DataColumn } from "@/components/ui/DataTable";
import { useLocalTable } from "@/components/ui/useLocalTable";
import { periodLabel, quotePurchase } from "@store-builder/shared/modules/billing/billing";
import LinearProgress from "@mui/material/LinearProgress";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import PlanCard from "./PlanCard";
import { color, gradient, radius, shadow } from "@/theme/tokens";
import { getBilling, payPlan, type StoreBillingDto } from "@/client/api";
import { goToGateway } from "@/client/shop";
import { PAYMENT_STATUS_COLORS, PAYMENT_STATUS_LABELS, paymentTitle } from "./paymentLabels";
import { TextLink } from "@/components/NextLinks";
import { date, failText, toman } from "@/components/orders/labels";

const fa = (n: number) => n.toLocaleString("fa-IR");
const day = (iso: string) => new Date(iso).toLocaleDateString("fa-IR", { dateStyle: "medium" });

/** The store's subscription: what is running, the plans on sale (bought here: wallet credit first, the rest through the gateway), and what was paid. */
export default function BillingView({ storeId }: { storeId: string }) {
  const [b, setB] = useState<StoreBillingDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ planId: string; useWallet: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const load = useCallback(() => getBilling(storeId).then(setB).catch((e) => setError(failText(e))), [storeId]);
  useEffect(() => {
    let live = true;
    getBilling(storeId).then((r) => live && setB(r)).catch((e) => live && setError(failText(e)));
    return () => {
      live = false;
    };
  }, [storeId]);

  const [periodChoice, setPeriod] = useState<number | null>(null);
  const plans = b?.plans ?? [];
  const periods = [...new Set(plans.map((p) => p.durationDays))].sort((x, y) => x - y);
  // the period shown first: yearly when offered, else the longest
  const period = periodChoice !== null && periods.includes(periodChoice) ? periodChoice : periods.includes(365) ? 365 : periods.at(-1) ?? 0;
  const shown = plans
    .filter((p) => p.durationDays === period)
    .map((plan) => {
      // cheaper per month than the same tier's shortest period
      const shortest = plan.tier ? plans.filter((x) => x.tier === plan.tier).sort((x, y) => x.durationDays - y.durationDays)[0] : undefined;
      const saving = shortest && shortest.durationDays < plan.durationDays && shortest.priceToman > 0
        ? Math.round((1 - plan.priceToman / plan.durationDays / (shortest.priceToman / shortest.durationDays)) * 100) : 0;
      return { plan, saving: saving >= 5 ? saving : 0 };
    })
    .sort((x, y) => x.plan.sortOrder - y.plan.sortOrder || x.plan.priceToman - y.plan.priceToman);

  async function pay() {
    if (!choice) return;
    setBusy(true);
    setPayError(null);
    try {
      const r = await payPlan(storeId, choice.planId, choice.useWallet);
      if (r.status === "activated") {
        setNotice(`اشتراک «${r.subscription.planName}» فعال شد.`);
        setChoice(null);
        await load();
        setBusy(false);
        return;
      }
      if (!goToGateway(r.url)) {
        setPayError("نشانی درگاه معتبر نبود؛ دوباره تلاش کنید.");
        setBusy(false);
      }
    } catch (e) {
      setPayError(failText(e));
      setBusy(false);
    }
  }
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!b) return <Skeleton variant="rounded" height={160} />;
  const s = b.state;
  return (
    <Stack spacing={3.5}>
      <Box>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>اشتراک</Typography>
        <Typography variant="body2" color="text.secondary">اشتراک فروشگاه شما و پلن‌ها. پلن را همین‌جا می‌خرید یا تمدید می‌کنید؛ اول از اعتبار کیف پول کم می‌شود و بقیه را در درگاه پرداخت می‌کنید.</Typography>
      </Box>

      {notice && <Alert severity="success" role="status" data-testid="pay-notice" onClose={() => setNotice(null)}>{notice}</Alert>}
      {b.openPayment && (
        <Alert severity="warning" data-testid="open-payment">
          یک پرداخت ({paymentTitle(b.openPayment)}، {toman(b.openPayment.amountToman)}) هنوز تمام نشده است. اگر آن را در درگاه کامل کرده‌اید چند دقیقه صبر کنید و صفحه را تازه کنید؛ در غیر این صورت چند دقیقه بعد می‌توانید دوباره تلاش کنید.
          <Button size="small" sx={{ marginInlineStart: 1 }} onClick={() => load()}>تازه‌سازی</Button>
        </Alert>
      )}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1.25fr) minmax(0, 1fr)" } }}>
        <Box
          data-testid="subscription-card"
          sx={{ position: "relative", overflow: "hidden", p: { xs: 2.5, md: 3 }, borderRadius: `${radius.lg}px`, background: s.kind === "active" ? gradient.brandDeep : color.surfaceInverse, color: color.textInverse, boxShadow: shadow.md }}
        >
          <Typography variant="body2" sx={{ color: color.textInverseMuted }}>اشتراک فعلی</Typography>
          {s.kind === "none" || !b.subscription ? (
            <>
              <Typography sx={{ fontSize: 24, fontWeight: 900, my: 0.5 }}>نسخهٔ رایگان</Typography>
              <Typography variant="body2" sx={{ color: color.textInverseMuted }}>هنوز اشتراکی برای این فروشگاه ثبت نشده است. با خرید یکی از پلن‌های زیر، سقف محصولات و همکاران بالا می‌رود.</Typography>
            </>
          ) : (
            <>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flexWrap: "wrap", my: 0.5 }}>
                <Typography sx={{ fontSize: 24, fontWeight: 900 }}>{b.subscription.planName}</Typography>
                <Chip size="small" label={s.kind === "active" ? `فعال · ${fa(s.daysLeft)} روز مانده` : "منقضی شده"} sx={{ bgcolor: s.kind === "active" ? color.successSoft : color.errorSoft, color: s.kind === "active" ? color.success : color.error, fontWeight: 700 }} />
              </Stack>
              <Typography variant="body2" sx={{ color: color.textInverseMuted }}>از {day(b.subscription.startsAt)} تا {day(b.subscription.endsAt)}</Typography>
              {s.kind === "active" && (() => {
                const total = Math.max(1, (new Date(b.subscription.endsAt).getTime() - new Date(b.subscription.startsAt).getTime()) / 86_400_000);
                const left = Math.min(100, Math.max(0, (s.daysLeft / total) * 100));
                return (
                  <Box sx={{ mt: 2 }}>
                    <LinearProgress variant="determinate" value={left} aria-label="زمان باقی‌ماندهٔ اشتراک" sx={{ height: 8, borderRadius: 4, bgcolor: "rgba(255,255,255,.2)", "& .MuiLinearProgress-bar": { bgcolor: color.onPrimary } }} />
                    <Typography variant="caption" sx={{ color: color.textInverseMuted }}>{s.daysLeft <= 14 ? "کمتر از دو هفته مانده؛ برای بی‌وقفه ماندن فروشگاه تمدید کنید." : "اشتراک شما برقرار است."}</Typography>
                  </Box>
                );
              })()}
            </>
          )}
          {b.referralDiscountPercent > 0 && (
            <Alert severity="success" sx={{ mt: 2 }} data-testid="invite-discount">
              شما با کد معرف دعوت شده‌اید: اولین خرید اشتراک شما {fa(b.referralDiscountPercent)}٪ تخفیف دارد (خودکار اعمال می‌شود).
            </Alert>
          )}
        </Box>

        <Box data-testid="limits-card" component="section" aria-labelledby="limits-h" sx={{ p: { xs: 2.5, md: 3 }, borderRadius: `${radius.lg}px`, bgcolor: color.surface, border: `1px solid ${color.border}`, boxShadow: shadow.sm }}>
          <Typography id="limits-h" component="h3" sx={{ fontWeight: 800, mb: 0.5 }}>سقف‌های فروشگاه شما</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {b.free ? "اشتراک فعالی ندارید؛ سقف‌های رایگان اعمال می‌شود. کالاها و همکاران موجود حذف نمی‌شوند، فقط افزودن تازه از سقف می‌گذرد." : "سقف‌های پلن فعلی شما."}
          </Typography>
          <Stack spacing={2}>
            <Usage label="محصولات" used={b.usage.products} limit={b.limits.maxProducts} />
            <Usage label="همکاران و دعوت‌ها" used={b.usage.staff} limit={b.limits.maxStaff} />
          </Stack>
        </Box>
      </Box>

      <Box component="section" aria-labelledby="plans-h">
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { md: "flex-end" }, justifyContent: "space-between", mb: 2.5 }}>
          <Box>
            <Typography id="plans-h" component="h3" sx={{ fontWeight: 900, fontSize: { xs: 20, md: 24 } }}>پلن مناسب فروشگاهتان را انتخاب کنید</Typography>
            <Typography variant="body2" color="text.secondary">هر وقت خواستید می‌توانید پلن را تمدید یا عوض کنید؛ دوره‌های بلندتر ماهانه ارزان‌ترند.</Typography>
          </Box>
          {periods.length > 1 && (
            <ToggleButtonGroup exclusive value={period} onChange={(_e, v) => v && setPeriod(v)} aria-label="دورهٔ اشتراک" size="small" color="primary" sx={{ bgcolor: color.surface, borderRadius: `${radius.pill}px`, p: 0.5, boxShadow: shadow.sm, "& .MuiToggleButton-root": { border: 0, borderRadius: `${radius.pill}px !important`, px: 2, fontWeight: 700 } }}>
              {periods.map((d) => <ToggleButton key={d} value={d}>{periodLabel(d)}</ToggleButton>)}
            </ToggleButtonGroup>
          )}
        </Stack>
        {b.plans.length === 0 && <Typography color="text.secondary">فعلاً پلنی برای فروش تعریف نشده است.</Typography>}
        <Box component="ul" aria-label="پلن‌ها" sx={{ listStyle: "none", m: 0, p: 0, pt: 1, display: "grid", gap: 2.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: `repeat(${Math.min(3, Math.max(1, shown.length))}, minmax(0, 1fr))` } }}>
          {shown.map(({ plan: p, saving }, i) => {
            // the next-cheaper card shown, when this plan has all of its features: list only what this one adds
            const prev = i > 0 ? shown[i - 1]!.plan : null;
            const includes = prev && prev.features.length >= 3 && prev.features.every((f) => p.features.includes(f)) ? { name: prev.name, features: prev.features } : undefined;
            return (
            <PlanCard
              key={p.id}
              plan={p}
              includes={includes}
              savingPercent={saving}
              current={s.kind === "active" && b.subscription?.planName === p.name}
              action={
                <Button
                  variant={p.highlight || choice?.planId === p.id ? "contained" : "outlined"}
                  size="large"
                  fullWidth
                  onClick={() => { setChoice({ planId: p.id, useWallet: b.walletToman > 0 }); setPayError(null); setNotice(null); }}
                  aria-label={`خرید پلن ${p.name}`}
                  aria-pressed={choice?.planId === p.id}
                >
                  {s.kind === "active" ? (b.subscription?.planName === p.name ? "تمدید" : "تغییر به این پلن") : "خرید"}
                </Button>
              }
            />
            );
          })}
        </Box>
        {choice && (() => {
          const plan = b.plans.find((x) => x.id === choice.planId);
          if (!plan) return null;
          const q = quotePurchase({ price: plan.priceToman, invited: b.referralDiscountPercent > 0, walletBalance: b.walletToman, useWallet: choice.useWallet });
          const blocked = q.cash > 0 && !b.gatewayReady;
          return (
            <Paper variant="outlined" sx={{ p: { xs: 2, md: 2.5 }, mt: 2.5, borderRadius: `${radius.lg}px`, borderColor: color.primaryBorder, bgcolor: color.primarySoft }} component="section" aria-labelledby="checkout-h" data-testid="plan-checkout">
              <Typography id="checkout-h" component="h4" sx={{ fontWeight: 800, mb: 1.5 }}>پرداخت پلن «{plan.name}» ({periodLabel(plan.durationDays)})</Typography>
              <Stack spacing={0.75} sx={{ mb: 1.5, maxWidth: 420 }}>
                <Row label="قیمت" value={toman(q.price)} />
                {q.discount > 0 && <Row label={`تخفیف دعوت (${fa(b.referralDiscountPercent)}٪)`} value={`− ${toman(q.discount)}`} />}
                {q.walletUsed > 0 && <Row label="از کیف پول" value={`− ${toman(q.walletUsed)}`} />}
                <Typography sx={{ fontWeight: 800, pt: 0.75, borderTop: `1px dashed ${color.borderStrong}` }} data-testid="checkout-cash">{q.cash > 0 ? `پرداخت از درگاه: ${toman(q.cash)}` : "پرداخت کامل از کیف پول"}</Typography>
              </Stack>
              {b.walletToman > 0 && (
                <FormControlLabel control={<Checkbox checked={choice.useWallet} onChange={(e) => setChoice({ ...choice, useWallet: e.target.checked })} />} label={`استفاده از اعتبار کیف پول (موجودی ${toman(b.walletToman)})`} />
              )}
              {blocked && <Alert severity="info" sx={{ my: 1 }}>پرداخت آنلاین فعلاً در دسترس نیست. با اعتبار کیف پول می‌توانید بخرید یا با پشتیبانی تماس بگیرید.</Alert>}
              {payError && <Alert severity="error" role="alert" sx={{ my: 1 }}>{payError}</Alert>}
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button variant="contained" size="large" onClick={pay} disabled={busy || blocked || !!b.openPayment}>{q.cash > 0 ? "رفتن به درگاه پرداخت" : "فعال‌سازی اشتراک"}</Button>
                <Button onClick={() => setChoice(null)} disabled={busy}>انصراف</Button>
              </Stack>
            </Paper>
          );
        })()}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          برای شارژ کیف پول به صفحهٔ <TextLink href={`/dashboard/stores/${storeId}/wallet`} underline="always">کیف پول</TextLink> بروید. اگر در پرداخت مشکلی داشتید از <TextLink href={`/dashboard/stores/${storeId}/tickets`} underline="always">درخواست پشتیبانی</TextLink> کمک بگیرید.
        </Typography>
      </Box>

      {b.payments.length > 0 && (
        <Box component="section" aria-labelledby="payments-h">
          <Typography id="payments-h" variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1 }}>پرداخت‌های درگاه</Typography>
          <PaymentsTable payments={b.payments} />
        </Box>
      )}

      <Box component="section" aria-labelledby="purchases-h">
        <Typography id="purchases-h" variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1 }}>خریدهای ثبت‌شده</Typography>
        <PurchasesTable purchases={b.purchases} />
      </Box>
    </Stack>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 100;
  const near = pct >= 85;
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
        <Typography variant="body2">{label}</Typography>
        <Typography variant="body2"><strong>{fa(used)}</strong> از {fa(limit)}</Typography>
      </Stack>
      <LinearProgress variant="determinate" value={pct} color={near ? "warning" : "primary"} aria-label={`${label}: ${fa(used)} از ${fa(limit)}`} sx={{ height: 8, borderRadius: 4 }} />
    </Box>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between" }}>
      <Typography variant="body2">{label}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{value}</Typography>
    </Stack>
  );
}

const PAYMENT_COLUMNS: DataColumn[] = [
  { key: "date", label: "تاریخ", nowrap: true, primary: true },
  { key: "what", label: "بابت" },
  { key: "amount", label: "مبلغ", nowrap: true },
  { key: "status", label: "وضعیت" },
  { key: "ref", label: "کد پیگیری", nowrap: true },
];

function PaymentsTable({ payments }: { payments: StoreBillingDto["payments"] }) {
  const t = useLocalTable(payments, (p) => `${paymentTitle(p)} ${p.refId ?? ""}`, 10);
  return (
    <DataTable
      ariaLabel="پرداخت‌های درگاه"
      columns={PAYMENT_COLUMNS}
      rows={
        t.pageItems?.map((p) => ({
          id: p.id,
          testId: "payment-row",
          cells: {
            date: date(p.createdAt),
            what: paymentTitle(p),
            amount: toman(p.amountToman),
            status: <Chip size="small" color={PAYMENT_STATUS_COLORS[p.status]} variant={p.status === "PAID" ? "filled" : "outlined"} label={PAYMENT_STATUS_LABELS[p.status]} />,
            ref: <span dir="ltr">{p.refId ?? "—"}</span>,
          },
        })) ?? null
      }
      search={payments.length > 5 ? { mode: "local", value: t.query, onChange: t.setQuery, placeholder: "جست‌وجو در بابت یا کد پیگیری" } : undefined}
      emptyText="پرداختی با این جست‌وجو پیدا نشد."
      pagination={{ mode: "pages", page: t.page, pageCount: t.pageCount, onChange: t.setPage }}
    />
  );
}

const PURCHASE_COLUMNS: DataColumn[] = [
  { key: "date", label: "تاریخ", nowrap: true, primary: true },
  { key: "plan", label: "پلن" },
  { key: "price", label: "قیمت", nowrap: true },
  { key: "discount", label: "تخفیف", nowrap: true },
  { key: "wallet", label: "از کیف پول", nowrap: true },
  { key: "cash", label: "پرداخت‌شده", nowrap: true },
];

function PurchasesTable({ purchases }: { purchases: StoreBillingDto["purchases"] }) {
  const t = useLocalTable(purchases, (p) => p.planName, 10);
  return (
    <DataTable
      ariaLabel="خریدهای ثبت‌شده"
      columns={PURCHASE_COLUMNS}
      rows={
        t.pageItems?.map((p) => ({
          id: p.id,
          testId: "purchase-row",
          cells: {
            date: date(p.createdAt),
            plan: p.planName,
            price: toman(p.priceToman),
            discount: p.discountToman ? toman(p.discountToman) : "—",
            wallet: p.walletUsedToman ? toman(p.walletUsedToman) : "—",
            cash: toman(p.cashToman),
          },
        })) ?? null
      }
      search={purchases.length > 5 ? { mode: "local", value: t.query, onChange: t.setQuery, placeholder: "جست‌وجو در نام پلن" } : undefined}
      emptyText={t.query ? "خریدی با این جست‌وجو پیدا نشد." : "هنوز خریدی ثبت نشده است."}
      pagination={{ mode: "pages", page: t.page, pageCount: t.pageCount, onChange: t.setPage }}
    />
  );
}

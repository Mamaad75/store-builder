"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { createPlan, listPlans, updatePlan, type PlanDto } from "@/client/platform-api";
import { toman } from "@/components/orders/labels";
import PlanCard from "@/components/finance/PlanCard";
import { color, radius } from "@/theme/tokens";
import { MAX_PRODUCTS_PER_STORE } from "@store-builder/shared/modules/products/schemas";
import { MAX_STAFF_PER_STORE } from "@store-builder/shared/modules/access/permissions";
import { PLAN_FEATURES, PLAN_FEATURE_KEYS, PLAN_PERIODS, RECOMMENDED_PLANS, monthlyEquivalent, periodLabel, type PlanFeature } from "@store-builder/shared/modules/billing/billing";

const fa = (n: number) => n.toLocaleString("fa-IR");
type Form = {
  name: string; tier: string; tagline: string; description: string; price: string; compareAt: string; days: string;
  maxProducts: string; maxStaff: string; features: PlanFeature[]; highlight: boolean; sortOrder: string; active: boolean;
};
const EMPTY: Form = { name: "", tier: "", tagline: "", description: "", price: "", compareAt: "", days: "30", maxProducts: "100", maxStaff: "3", features: [], highlight: false, sortOrder: "0", active: true };
const ascii = (v: string) => v.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٬]/g, "");
const num = (v: string) => (/^\d+$/.test(ascii(v)) ? Number(ascii(v)) : NaN);
const firstError = (e: unknown) => (e instanceof Error && e.name === "ValidationError" ? (Object.values((e as Error & { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {}).flat()[0] ?? "مقدارها را بررسی کنید.") : "ذخیره ممکن نشد؛ دوباره تلاش کنید.");
const formOf = (p: PlanDto): Form => ({
  name: p.name, tier: p.tier, tagline: p.tagline, description: p.description, price: String(p.priceToman), compareAt: p.compareAtToman ? String(p.compareAtToman) : "",
  days: String(p.durationDays), maxProducts: String(p.maxProducts), maxStaff: String(p.maxStaff), features: [...p.features], highlight: p.highlight, sortOrder: String(p.sortOrder), active: p.active,
});

/**
 * The subscription plans (platform staff). A plan is one PERIOD of a TIER: plans with the same tier key show to merchants as one card
 * with a period switch (3 months / 6 months / yearly). A plan is never deleted: switching it off only stops new purchases.
 */
export default function PlansManager() {
  const [plans, setPlans] = useState<PlanDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => listPlans().then(setPlans).catch(() => setError("بارگذاری ممکن نشد.")), []);
  useEffect(() => {
    load();
  }, [load]);

  const tiers = useMemo(() => {
    const groups = new Map<string, PlanDto[]>();
    for (const p of plans ?? []) groups.set(p.tier || `#${p.id}`, [...(groups.get(p.tier || `#${p.id}`) ?? []), p]);
    return [...groups.entries()]
      .map(([key, items]) => ({ key, items: items.sort((a, b) => a.durationDays - b.durationDays) }))
      .sort((a, b) => Math.min(...a.items.map((p) => p.sortOrder)) - Math.min(...b.items.map((p) => p.sortOrder)) || a.items[0]!.priceToman - b.items[0]!.priceToman);
  }, [plans]);
  const tierKeys = useMemo(() => [...new Set([...(plans ?? []).map((p) => p.tier).filter(Boolean), "starter", "growth", "pro"])], [plans]);

  function bodyOf(f: Form) {
    return {
      name: f.name, tier: f.tier.trim(), tagline: f.tagline, description: f.description, priceToman: num(f.price), compareAtToman: f.compareAt.trim() ? num(f.compareAt) : null,
      durationDays: num(f.days), maxProducts: num(f.maxProducts), maxStaff: num(f.maxStaff), features: f.features, highlight: f.highlight, sortOrder: num(f.sortOrder || "0"), active: f.active,
    };
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      await (editing.id ? updatePlan(editing.id, bodyOf(editing.form)) : createPlan(bodyOf(editing.form)));
      setEditing(null);
      setNotice("پلن ذخیره شد.");
      await load();
    } catch (err) {
      setError(firstError(err));
    } finally {
      setBusy(false);
    }
  }
  /** The three recommended tiers x three periods, created OFF (only those not there yet: same tier and period). */
  async function createRecommended() {
    const missing = RECOMMENDED_PLANS.filter((r) => !(plans ?? []).some((p) => p.tier === r.tier && p.durationDays === r.durationDays));
    if (!missing.length) return setNotice("همهٔ پلن‌های پیشنهادی از قبل ساخته شده‌اند.");
    if (!window.confirm(`${fa(missing.length)} پلن پیشنهادی (پایه، رشد، حرفه‌ای؛ ۳ ماهه، ۶ ماهه و سالانه) به‌صورت غیرفعال ساخته شود؟ بعد از بررسی، هر کدام را فعال کنید.`)) return;
    setBusy(true);
    setError(null);
    try {
      for (const p of missing) await createPlan(p);
      setNotice(`${fa(missing.length)} پلن پیشنهادی ساخته شد (غیرفعال). قیمت‌ها را بررسی و بعد فعال کنید.`);
    } catch (err) {
      setError(firstError(err));
    } finally {
      setBusy(false);
      await load();
    }
  }
  const set = (patch: Partial<Form>) => setEditing((x) => (x ? { ...x, form: { ...x.form, ...patch } } : x));

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, gap: 1.5 }}>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 640 }}>
          هر پلن یک «دوره» از یک «سطح» است (مثلاً رشد ۳ ماهه، رشد سالانه). پلن‌هایی که شناسهٔ سطح یکسان دارند، به فروشنده یک کارت با انتخاب دوره نشان داده می‌شوند. پلن‌های فعال در «مالی ← اشتراک» فروشگاه‌ها دیده می‌شوند.
        </Typography>
        {!editing && (
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
            <Button variant="outlined" onClick={createRecommended} disabled={busy} data-testid="recommended-plans">ساخت پلن‌های پیشنهادی</Button>
            <Button variant="contained" onClick={() => { setEditing({ id: null, form: EMPTY }); setNotice(null); }}>پلن تازه</Button>
          </Stack>
        )}
      </Stack>
      {error && <Alert severity="error" role="alert">{error}</Alert>}
      {notice && <Alert severity="success" role="status" onClose={() => setNotice(null)}>{notice}</Alert>}
      {editing && <PlanForm editing={editing} set={set} save={save} busy={busy} tierKeys={tierKeys} cancel={() => { setEditing(null); setError(null); }} />}

      {!plans && !error && <Skeleton variant="rounded" height={120} />}
      {plans && plans.length === 0 && <Typography color="text.secondary">هنوز پلنی نساخته‌اید. با «ساخت پلن‌های پیشنهادی» سه سطح آماده (غیرفعال) بسازید و بعد قیمت‌ها را تنظیم کنید.</Typography>}
      {tiers.length > 0 && (
        <Box component="ul" aria-label="پلن‌ها" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 2 }}>
          {tiers.map(({ key, items }) => {
            const first = items[0]!;
            return (
              <Paper key={key} component="li" variant="outlined" sx={{ p: { xs: 1.5, md: 2 }, borderRadius: `${radius.lg}px` }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5, mb: 1.25 }}>
                  <Typography component="h3" sx={{ fontWeight: 800, fontSize: 17 }}>{first.name}</Typography>
                  {first.tier && <Chip size="small" variant="outlined" label={first.tier} sx={{ direction: "ltr" }} />}
                  {items.some((p) => p.highlight) && <Chip size="small" color="primary" label="محبوب‌ترین" />}
                  {first.tagline && <Typography variant="body2" color="text.secondary" sx={{ width: "100%" }}>{first.tagline}</Typography>}
                </Stack>
                <Box component="ul" aria-label={`دوره‌های ${first.name}`} sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
                  {items.map((p) => (
                    <Box
                      key={p.id}
                      component="li"
                      data-testid="plan-row"
                      sx={{ p: 1.25, borderRadius: `${radius.md}px`, bgcolor: color.surfaceMuted, display: "flex", gap: 1.5, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700 }}>
                          {periodLabel(p.durationDays)} · {p.priceToman === 0 ? "رایگان" : toman(p.priceToman)}
                          {p.compareAtToman && <Box component="s" sx={{ color: color.textMuted, fontWeight: 400, mx: 1, fontSize: 14 }}>{toman(p.compareAtToman)}</Box>}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {fa(p.durationDays)} روز · تا {fa(p.maxProducts)} محصول · {fa(p.maxStaff)} همکار · {fa(p.features.length)} امکان
                          {p.priceToman > 0 && p.durationDays > 31 && ` · ماهانه حدود ${toman(monthlyEquivalent(p.priceToman, p.durationDays))}`}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Chip size="small" color={p.active ? "success" : "default"} variant={p.active ? "filled" : "outlined"} label={p.active ? "فعال" : "غیرفعال"} />
                        <Button size="small" onClick={() => { setEditing({ id: p.id, form: formOf(p) }); setNotice(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={`ویرایش پلن ${p.name} ${periodLabel(p.durationDays)}`}>ویرایش</Button>
                      </Stack>
                    </Box>
                  ))}
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box component="fieldset" sx={{ border: `1px solid ${color.border}`, borderRadius: `${radius.md}px`, p: 2, m: 0, minWidth: 0 }}>
      <Typography component="legend" sx={{ px: 0.75, fontWeight: 700, fontSize: 15 }}>{title}</Typography>
      <Stack spacing={2}>{children}</Stack>
    </Box>
  );
}

function PlanForm({ editing, set, save, busy, cancel, tierKeys }: {
  editing: { id: string | null; form: Form }; set: (p: Partial<Form>) => void; save: (e: FormEvent) => void; busy: boolean; cancel: () => void; tierKeys: string[];
}) {
  const f = editing.form;
  const days = num(f.days);
  const preset = PLAN_PERIODS.find((p) => p.days === days)?.days ?? "custom";
  const allChecked = f.features.length === PLAN_FEATURE_KEYS.length;
  const preview = {
    name: f.name || "نام پلن", tagline: f.tagline, description: f.description, priceToman: Number.isFinite(num(f.price)) ? num(f.price) : 0,
    compareAtToman: Number.isFinite(num(f.compareAt)) && num(f.compareAt) > num(f.price) ? num(f.compareAt) : null,
    durationDays: Number.isFinite(days) && days > 0 ? days : 30, maxProducts: Number.isFinite(num(f.maxProducts)) ? num(f.maxProducts) : 0,
    maxStaff: Number.isFinite(num(f.maxStaff)) ? num(f.maxStaff) : 0, features: f.features, highlight: f.highlight,
  };
  return (
    <Paper variant="outlined" component="form" onSubmit={save} noValidate sx={{ p: { xs: 2, md: 2.5 }, borderRadius: `${radius.lg}px` }}>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 800, mb: 2 }}>{editing.id ? "ویرایش پلن" : "پلن تازه"}</Typography>
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) 330px" }, alignItems: "start" }}>
        <Stack spacing={2}>
          <Section title="معرفی">
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="نام پلن" value={f.name} onChange={(e) => set({ name: e.target.value })} required fullWidth slotProps={{ htmlInput: { maxLength: 60 } }} helperText="همان نام برای همهٔ دوره‌های یک سطح" />
              <Autocomplete
                freeSolo
                fullWidth
                options={tierKeys}
                value={f.tier}
                onInputChange={(_e, v) => set({ tier: v })}
                renderInput={(params) => <TextField {...params} label="شناسهٔ سطح" helperText="مثل growth؛ دوره‌های یک سطح شناسهٔ یکسان دارند (خالی = پلن مستقل)" slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, dir: "ltr", maxLength: 30 } }} />}
              />
            </Stack>
            <TextField label="شعار کوتاه (اختیاری)" value={f.tagline} onChange={(e) => set({ tagline: e.target.value })} slotProps={{ htmlInput: { maxLength: 120 } }} helperText="یک خط زیر نام: برای چه فروشگاهی مناسب است" />
            <TextField label="توضیح (اختیاری)" value={f.description} onChange={(e) => set({ description: e.target.value })} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 300 } }} />
          </Section>

          <Section title="دوره و قیمت">
            <Box>
              <Typography variant="body2" sx={{ mb: 0.75 }} id="period-label">دورهٔ اشتراک</Typography>
              <ToggleButtonGroup exclusive size="small" color="primary" aria-labelledby="period-label" value={preset} onChange={(_e, v) => v && v !== "custom" && set({ days: String(v) })} sx={{ flexWrap: "wrap" }}>
                {PLAN_PERIODS.map((p) => <ToggleButton key={p.days} value={p.days}>{p.label}</ToggleButton>)}
                <ToggleButton value="custom" disabled={preset !== "custom"}>دلخواه</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="مدت (روز)" value={f.days} onChange={(e) => set({ days: e.target.value })} required slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText="برای دورهٔ دلخواه، تعداد روز را بنویسید" />
              <TextField label="قیمت (تومان)" value={f.price} onChange={(e) => set({ price: e.target.value })} required slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText={Number.isFinite(num(f.price)) && num(f.price) > 0 ? `${toman(num(f.price))}${days > 31 ? ` · ماهانه حدود ${toman(monthlyEquivalent(num(f.price), days))}` : ""}` : "۰ = رایگان"} />
              <TextField label="قیمت قبل از تخفیف (اختیاری)" value={f.compareAt} onChange={(e) => set({ compareAt: e.target.value })} slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText="فقط قیمت واقعی قبلی؛ خط‌خورده نمایش داده می‌شود" />
            </Stack>
          </Section>

          <Section title="سقف‌ها">
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="سقف محصولات" value={f.maxProducts} onChange={(e) => set({ maxProducts: e.target.value })} required fullWidth slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText={`حداکثر ${fa(MAX_PRODUCTS_PER_STORE)}`} />
              <TextField label="سقف همکاران" value={f.maxStaff} onChange={(e) => set({ maxStaff: e.target.value })} required fullWidth slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText={`عضو تیم و دعوت‌های در انتظار؛ ۰ = فقط مالک (حداکثر ${fa(MAX_STAFF_PER_STORE)})`} />
            </Stack>
          </Section>

          <Section title="امکانات روی کارت">
            <Typography variant="body2" color="text.secondary" sx={{ mt: -0.5 }}>
              فقط امکاناتی که در پلتفرم واقعاً هست. این فهرست روی کارت پلن نمایش داده می‌شود؛ فعلاً استفاده از امکانات را محدود نمی‌کند (فقط سقف محصولات و همکاران اعمال می‌شود).
            </Typography>
            <FormControlLabel control={<Checkbox checked={allChecked} indeterminate={f.features.length > 0 && !allChecked} onChange={(e) => set({ features: e.target.checked ? [...PLAN_FEATURE_KEYS] : [] })} />} label="همهٔ امکانات" />
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, columnGap: 2 }}>
              {PLAN_FEATURE_KEYS.map((k) => (
                <FormControlLabel
                  key={k}
                  control={<Checkbox size="small" checked={f.features.includes(k)} onChange={(e) => set({ features: e.target.checked ? [...f.features, k] : f.features.filter((x) => x !== k) })} />}
                  label={<Typography variant="body2">{PLAN_FEATURES[k]}</Typography>}
                />
              ))}
            </Box>
          </Section>

          <Section title="نمایش و فروش">
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
              <FormControlLabel control={<Switch checked={f.highlight} onChange={(e) => set({ highlight: e.target.checked })} />} label="«محبوب‌ترین» نمایش داده شود" />
              <TextField label="ترتیب نمایش" value={f.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} size="small" sx={{ maxWidth: 160 }} slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} helperText="کوچک‌تر = اول" />
              <FormControlLabel control={<Switch checked={f.active} onChange={(e) => set({ active: e.target.checked })} />} label="برای فروش فعال باشد" />
            </Stack>
          </Section>

          <Stack direction="row" spacing={1}>
            <Button type="submit" variant="contained" disabled={busy}>ذخیره</Button>
            <Button onClick={cancel} disabled={busy}>انصراف</Button>
          </Stack>
        </Stack>

        <Box sx={{ position: { lg: "sticky" }, top: { lg: 88 } }}>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }} color="text.secondary">پیش‌نمایش برای فروشنده</Typography>
          <PlanCard as="div" testId="plan-preview" plan={preview} action={<Button variant={preview.highlight ? "contained" : "outlined"} fullWidth tabIndex={-1} aria-hidden>خرید</Button>} />
        </Box>
      </Box>
    </Paper>
  );
}

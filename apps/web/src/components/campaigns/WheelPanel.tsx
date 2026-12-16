"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddRounded from "@mui/icons-material/AddRounded";
import CasinoOutlined from "@mui/icons-material/CasinoOutlined";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ReplayRounded from "@mui/icons-material/ReplayRounded";
import {
  MAX_SEGMENTS,
  MIN_SEGMENTS,
  OCCASIONS,
  OCCASION_INFO,
  WHEEL_COLORS,
  WHEEL_PRIZES,
  WHEEL_PRIZE_LABELS,
  chances,
  prizeText,
  type Occasion,
  type WheelPrize,
} from "@store-builder/shared/modules/campaigns/campaigns";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { deleteStoreWheel, getStoreWheel, newWheelRound, saveStoreWheel, type StoreWheelDto } from "@/client/api";
import { failText } from "@/components/orders/labels";
import { localPhone } from "@/components/orders/AbandonedCarts";
import WheelSvg from "@/components/shop/WheelSvg";
import { color, radius } from "@/theme/tokens";

const fa = (n: number) => n.toLocaleString("fa-IR");
const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
const digits = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٬،\s]/g, "");

type Seg = { label: string; prize: WheelPrize; value: string; weight: string };
type Form = { title: string; occasion: Occasion; active: boolean; startsAt: string; endsAt: string; codeValidDays: string; minOrder: string; maxDiscount: string; segments: Seg[] };

/** A ready-made wheel: mostly small prizes, one empty slice, one rare big prize. */
const TEMPLATE: Form = {
  title: "گردونهٔ شانس یلدا",
  occasion: "YALDA",
  active: true,
  startsAt: "",
  endsAt: "",
  codeValidDays: "3",
  minOrder: "",
  maxDiscount: "200000",
  segments: [
    { label: "۵٪ تخفیف", prize: "PERCENT", value: "5", weight: "35" },
    { label: "ارسال رایگان", prize: "FREE_SHIPPING", value: "0", weight: "20" },
    { label: "۱۰٪ تخفیف", prize: "PERCENT", value: "10", weight: "20" },
    { label: "پوچ", prize: "NONE", value: "0", weight: "15" },
    { label: "۵۰ هزار تومان", prize: "FIXED", value: "50000", weight: "8" },
    { label: "۲۰٪ تخفیف", prize: "PERCENT", value: "20", weight: "2" },
  ],
};

const fromDto = (w: NonNullable<StoreWheelDto["wheel"]>): Form => ({
  title: w.title,
  occasion: w.occasion,
  active: w.active,
  startsAt: toLocal(w.startsAt),
  endsAt: toLocal(w.endsAt),
  codeValidDays: String(w.codeValidDays),
  minOrder: w.minOrder ? String(w.minOrder) : "",
  maxDiscount: w.maxDiscount ? String(w.maxDiscount) : "",
  segments: w.segments.map((s) => ({ label: s.label, prize: s.prize, value: String(s.value), weight: String(s.weight) })),
});

/** "گردونهٔ شانس": the store's one wheel: its slices and chances, a live preview, the codes it gave and to whom. */
export default function WheelPanel({ storeId }: { storeId: string }) {
  const [view, setView] = useState<StoreWheelDto | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      getStoreWheel(storeId)
        .then((v) => {
          setView(v);
          setForm(v.wheel ? fromDto(v.wheel) : null);
        })
        .catch((e) => setMessage({ ok: false, text: failText(e) })),
    [storeId],
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return null;
  if (!form)
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: "center", borderRadius: `${radius.lg}px` }}>
        <CasinoOutlined sx={{ fontSize: 44, color: "#be123c" }} aria-hidden />
        <Typography sx={{ fontWeight: 800, mt: 1 }}>گردونهٔ شانس فروشگاه</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, mx: "auto", my: 1 }}>
          مشتری‌های واردشده هر دور یک‌بار گردونه را می‌چرخانند و جایزه (کد تخفیف یک‌بارمصرف مخصوص خودشان) می‌گیرند. جایزه را سرور قرعه‌کشی
          می‌کند، با شانسی که شما تعیین می‌کنید.
        </Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => setForm(TEMPLATE)}>
          ساخت گردونه
        </Button>
      </Paper>
    );

  const f = form;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...f, [k]: v });
  const setSeg = (i: number, patch: Partial<Seg>) => setForm({ ...f, segments: f.segments.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const err = (k: string) => errors[k]?.[0];
  const odds = chances(f.segments.map((s) => ({ weight: Number(digits(s.weight)) || 0 })));
  const o = OCCASION_INFO[f.occasion];

  async function run(fn: () => Promise<StoreWheelDto | void>, ok: string) {
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const v = await fn();
      if (v) {
        setView(v);
        if (v.wheel) setForm(fromDto(v.wheel));
      } else await load();
      setMessage({ ok: true, text: ok });
    } catch (e) {
      if (e instanceof ValidationError) {
        setErrors(e.fieldErrors);
        setMessage({ ok: false, text: "چند مورد را اصلاح کنید." });
      } else setMessage({ ok: false, text: failText(e) });
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(
      () =>
        saveStoreWheel(storeId, {
          title: f.title,
          occasion: f.occasion,
          active: f.active,
          startsAt: fromLocal(f.startsAt),
          endsAt: fromLocal(f.endsAt),
          codeValidDays: digits(f.codeValidDays),
          minOrder: digits(f.minOrder),
          maxDiscount: digits(f.maxDiscount),
          segments: f.segments.map((s) => ({ label: s.label, prize: s.prize, value: s.prize === "PERCENT" || s.prize === "FIXED" ? digits(s.value) : 0, weight: digits(s.weight) })),
        }),
      "گردونه ذخیره شد.",
    );

  return (
    <Stack spacing={2.5}>
      {message && (
        <Alert severity={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
          {message.text}
        </Alert>
      )}
      {view.wheel && (
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0,1fr))", sm: "repeat(4, minmax(0,1fr))" } }}>
          <Stat label="وضعیت" value={view.open ? "روی فروشگاه فعال" : "خاموش"} tone={view.open ? color.success : color.textSecondary} />
          <Stat label="چرخش‌ها" value={fa(view.stats?.spins ?? 0)} />
          <Stat label="کد جایزه داده شد" value={fa(view.stats?.won ?? 0)} />
          <Stat label="کد استفاده شد" value={fa(view.stats?.used ?? 0)} />
        </Box>
      )}

      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1fr) 300px" }, alignItems: "start" }}>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: `${radius.lg}px`, display: "grid", gap: 2 }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField label="عنوان" value={f.title} onChange={(e) => set("title", e.target.value)} error={!!err("title")} helperText={err("title") ?? " "} fullWidth slotProps={{ htmlInput: { maxLength: 60 } }} />
            <TextField select label="مناسبت (رنگ‌ها)" value={f.occasion} onChange={(e) => set("occasion", e.target.value as Occasion)} sx={{ minWidth: 170 }} helperText=" ">
              {OCCASIONS.map((k) => (
                <MenuItem key={k} value={k}>
                  {OCCASION_INFO[k].label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
              بخش‌های گردونه ({fa(f.segments.length)} از حداکثر {fa(MAX_SEGMENTS)})
            </Typography>
            {err("segments") && (
              <Alert severity="error" sx={{ mb: 1 }}>
                {err("segments")}
              </Alert>
            )}
            <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1, gridTemplateColumns: "minmax(0,1fr)" }} aria-label="بخش‌های گردونه">
              {f.segments.map((s, i) => (
                <Paper component="li" key={i} variant="outlined" sx={{ p: 1.25, borderRadius: `${radius.md}px`, borderInlineStart: `6px solid ${WHEEL_COLORS[i % WHEEL_COLORS.length]}` }} data-testid="wheel-segment">
                  <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr 1fr", sm: "1.4fr 1.3fr 1fr 0.9fr auto" }, alignItems: "start" }}>
                    <TextField size="small" label="متن روی گردونه" value={s.label} onChange={(e) => setSeg(i, { label: e.target.value })} error={!!err(`segments.${i}.label`)} helperText={err(`segments.${i}.label`)} slotProps={{ htmlInput: { maxLength: 24 } }} />
                    <TextField size="small" select label="جایزه" value={s.prize} onChange={(e) => setSeg(i, { prize: e.target.value as WheelPrize })}>
                      {WHEEL_PRIZES.map((p) => (
                        <MenuItem key={p} value={p}>
                          {WHEEL_PRIZE_LABELS[p]}
                        </MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      size="small"
                      label={s.prize === "FIXED" ? "مبلغ" : "درصد"}
                      value={s.prize === "PERCENT" || s.prize === "FIXED" ? s.value : "—"}
                      disabled={!(s.prize === "PERCENT" || s.prize === "FIXED")}
                      onChange={(e) => setSeg(i, { value: e.target.value })}
                      error={!!err(`segments.${i}.value`)}
                      helperText={err(`segments.${i}.value`)}
                      slotProps={{ htmlInput: { inputMode: "numeric" }, input: { endAdornment: <InputAdornment position="end">{s.prize === "FIXED" ? "تومان" : s.prize === "PERCENT" ? "٪" : ""}</InputAdornment> } }}
                    />
                    <TextField size="small" label="وزن شانس" value={s.weight} onChange={(e) => setSeg(i, { weight: e.target.value })} error={!!err(`segments.${i}.weight`)} helperText={err(`segments.${i}.weight`) ?? `${fa(odds[i] ?? 0)}٪ شانس`} slotProps={{ htmlInput: { inputMode: "numeric" } }} />
                    <IconButton aria-label={`حذف بخش ${s.label || fa(i + 1)}`} disabled={f.segments.length <= MIN_SEGMENTS} onClick={() => setForm({ ...f, segments: f.segments.filter((_, j) => j !== i) })}>
                      <CloseRounded />
                    </IconButton>
                  </Box>
                </Paper>
              ))}
            </Box>
            <Button size="small" startIcon={<AddRounded />} sx={{ mt: 1 }} disabled={f.segments.length >= MAX_SEGMENTS} onClick={() => setForm({ ...f, segments: [...f.segments, { label: "", prize: "PERCENT", value: "5", weight: "10" }] })}>
              افزودن بخش
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              «وزن شانس» نسبی است: بخشی با وزن ۲۰ دو برابر بخشی با وزن ۱۰ می‌آید؛ وزن ۰ یعنی هرگز. خریداران شانس‌ها را نمی‌بینند.
            </Typography>
          </Box>

          <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(3, minmax(0,1fr))" } }}>
            <TextField label="اعتبار کد جایزه" value={f.codeValidDays} onChange={(e) => set("codeValidDays", e.target.value)} error={!!err("codeValidDays")} helperText={err("codeValidDays") ?? "۱ تا ۳۰ روز"} slotProps={{ input: { endAdornment: <InputAdornment position="end">روز</InputAdornment> }, htmlInput: { inputMode: "numeric" } }} />
            <TextField label="حداقل سفارش (اختیاری)" value={f.minOrder} onChange={(e) => set("minOrder", e.target.value)} error={!!err("minOrder")} helperText={err("minOrder") ?? "برای استفاده از کد"} slotProps={{ input: { endAdornment: <InputAdornment position="end">تومان</InputAdornment> }, htmlInput: { inputMode: "numeric" } }} />
            <TextField label="سقف تخفیف درصدی (اختیاری)" value={f.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} error={!!err("maxDiscount")} helperText={err("maxDiscount") ?? " "} slotProps={{ input: { endAdornment: <InputAdornment position="end">تومان</InputAdornment> }, htmlInput: { inputMode: "numeric" } }} />
          </Box>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField label="شروع (اختیاری)" type="datetime-local" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} slotProps={{ inputLabel: { shrink: true } }} fullWidth helperText=" " />
            <TextField label="پایان (اختیاری)" type="datetime-local" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} error={!!err("endsAt")} helperText={err("endsAt") ?? " "} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
          </Stack>
          <FormControlLabel control={<Switch checked={f.active} onChange={(e) => set("active", e.target.checked)} />} label="گردونه روی فروشگاه نمایش داده شود" />
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <Button variant="contained" onClick={() => void save()} disabled={busy}>
              {busy ? "در حال ذخیره…" : "ذخیرهٔ گردونه"}
            </Button>
            {view.wheel && (
              <>
                <Button
                  startIcon={<ReplayRounded />}
                  disabled={busy}
                  onClick={() => window.confirm("دور تازه شروع شود؟ همهٔ مشتری‌ها می‌توانند دوباره بچرخانند (کدهای قبلی تا پایان اعتبارشان معتبرند).") && void run(() => newWheelRound(storeId), "دور تازه شروع شد.")}
                >
                  شروع دور تازه (دور فعلی: {fa(view.wheel.round)})
                </Button>
                <Button color="error" disabled={busy} onClick={() => window.confirm("گردونه حذف شود؟") && void run(async () => void (await deleteStoreWheel(storeId)), "گردونه حذف شد.")}>
                  حذف گردونه
                </Button>
              </>
            )}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2, borderRadius: `${radius.lg}px`, textAlign: "center", position: { md: "sticky" }, top: { md: 88 } }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
            پیش‌نمایش
          </Typography>
          <Box sx={{ position: "relative", width: "100%", maxWidth: 260, mx: "auto", aspectRatio: "1" }}>
            <Box aria-hidden sx={{ position: "absolute", top: -6, left: "50%", transform: "translateX(-50%)", zIndex: 1, width: 0, height: 0, borderInline: "12px solid transparent", borderTop: `22px solid ${color.text}` }} />
            <WheelSvg slices={f.segments.map((s, i) => ({ label: s.label || "—", color: WHEEL_COLORS[i % WHEEL_COLORS.length]! }))} rim={o.bg} style={{ width: "100%", height: "100%" }} label="پیش‌نمایش گردونه" />
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            دکمهٔ «گردونهٔ شانس» پایین همهٔ صفحه‌های فروشگاه نمایش داده می‌شود.
          </Typography>
        </Paper>
      </Box>

      {view.wheel && (
        <Paper variant="outlined" sx={{ borderRadius: `${radius.lg}px`, overflow: "hidden" }}>
          <Typography sx={{ fontWeight: 800, p: 2, pb: 1 }}>آخرین چرخش‌ها</Typography>
          {view.recent.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
              هنوز کسی گردونه را نچرخانده است.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small" aria-label="آخرین چرخش‌ها">
                <TableHead>
                  <TableRow>
                    <TableCell>مشتری</TableCell>
                    <TableCell>جایزه</TableCell>
                    <TableCell>کد</TableCell>
                    <TableCell>زمان</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {view.recent.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        {r.customer.name || "بدون نام"}
                        <Typography variant="caption" color="text.secondary" component="div" dir="ltr" sx={{ textAlign: "end" }}>
                          {localPhone(r.customer.phone)}
                        </Typography>
                      </TableCell>
                      <TableCell>{prizeText(r.prize, r.value)}</TableCell>
                      <TableCell>
                        {r.code ? (
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                            <code dir="ltr">{r.code}</code>
                            {r.used ? <Chip size="small" color="success" label="استفاده شد" /> : r.expiresAt && new Date(r.expiresAt) < new Date() ? <Chip size="small" label="منقضی" /> : null}
                          </Stack>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{new Date(r.createdAt).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}
    </Stack>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: `${radius.lg}px`, bgcolor: color.surfaceTint, borderColor: color.borderTint }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 800, fontSize: 20, mt: 0.25, color: tone }}>{value}</Typography>
    </Paper>
  );
}

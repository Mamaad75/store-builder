"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddRounded from "@mui/icons-material/AddRounded";
import BoltRounded from "@mui/icons-material/BoltRounded";
import CloseRounded from "@mui/icons-material/CloseRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import { CAMPAIGN_STATE_LABELS, MAX_DEAL_PERCENT, OCCASIONS, OCCASION_INFO, dealPrice, type CampaignState, type Occasion } from "@store-builder/shared/modules/campaigns/campaigns";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { createCampaign, deleteCampaign, getCampaigns, searchProducts, updateCampaign, type CampaignDto } from "@/client/api";
import { failText, toman } from "@/components/orders/labels";
import { color, radius } from "@/theme/tokens";

const fa = (n: number) => n.toLocaleString("fa-IR");
const pad = (n: number) => String(n).padStart(2, "0");
/** ISO -> a datetime-local value (local time), and back. */
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : "");
const when = (iso: string) => new Date(iso).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
const STATE_COLOR: Record<CampaignState, "success" | "info" | "default" | "warning"> = { running: "success", scheduled: "info", ended: "default", off: "warning" };

type Line = { productId: string; name: string; price: number | null; percent: string };
type Form = { id: string | null; title: string; occasion: Occasion; startsAt: string; endsAt: string; active: boolean; lines: Line[] };

function emptyForm(): Form {
  const now = new Date();
  now.setSeconds(0, 0);
  return { id: null, title: OCCASION_INFO.YALDA.title, occasion: "YALDA", startsAt: toLocal(now.toISOString()), endsAt: toLocal(new Date(now.getTime() + 3 * 86_400_000).toISOString()), active: true, lines: [] };
}

/** "پیشنهاد شگفت‌انگیز": the store's campaigns (cards) and the form to create or change one. */
export default function DealsPanel({ storeId }: { storeId: string }) {
  const [rows, setRows] = useState<CampaignDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  const load = useCallback(
    () =>
      getCampaigns(storeId)
        .then((r) => {
          setRows(r);
          setError(null);
        })
        .catch((e) => setError(failText(e))),
    [storeId],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const edit = (c: CampaignDto) =>
    setForm({ id: c.id, title: c.title, occasion: c.occasion, startsAt: toLocal(c.startsAt), endsAt: toLocal(c.endsAt), active: c.active, lines: c.items.map((i) => ({ productId: i.productId, name: i.name, price: i.price, percent: String(i.percent) })) });

  async function remove(c: CampaignDto) {
    if (!window.confirm(`کمپین «${c.title}» حذف شود؟ قیمت محصولاتش همین حالا به حالت عادی برمی‌گردد.`)) return;
    try {
      await deleteCampaign(storeId, c.id);
      await load();
    } catch (e) {
      setError(failText(e));
    }
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ justifyContent: "space-between", alignItems: { sm: "center" } }}>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 640 }}>
          برای مناسبت‌هایی مثل شب یلدا، بلک فرایدی یا نوروز، چند محصول را برای مدت مشخص با تخفیف بفروشید. در این بازه قیمت تخفیفی همه‌جا اعمال
          می‌شود (فروشگاه، سبد خرید، پرداخت و ترب)، قیمت قبلی خط می‌خورد و بالای فروشگاه شمارش معکوس نمایش داده می‌شود.
        </Typography>
        <Button variant="contained" startIcon={<AddRounded />} onClick={() => setForm(emptyForm())} sx={{ flexShrink: 0 }}>
          کمپین تازه
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
      {rows && rows.length === 0 && (
        <Paper variant="outlined" sx={{ p: 4, textAlign: "center", borderRadius: `${radius.lg}px` }}>
          <BoltRounded sx={{ fontSize: 40, color: "#be123c" }} aria-hidden />
          <Typography sx={{ fontWeight: 800, mt: 1 }}>هنوز کمپینی نساخته‌اید</Typography>
          <Typography variant="body2" color="text.secondary">
            اولین پیشنهاد شگفت‌انگیز را بسازید؛ مثلاً «یلدای ۲۰٪» برای سه روز.
          </Typography>
        </Paper>
      )}
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2, minmax(0,1fr))" } }} aria-label="کمپین‌ها">
        {rows?.map((c) => {
          const o = OCCASION_INFO[c.occasion];
          const max = Math.max(...c.items.map((i) => i.percent));
          return (
            <Paper component="li" key={c.id} variant="outlined" data-testid="campaign-card" sx={{ borderRadius: `${radius.lg}px`, overflow: "hidden" }}>
              <Box sx={{ px: 2, py: 1.25, bgcolor: o.bg, color: o.fg, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                <Typography sx={{ fontWeight: 800 }} noWrap>
                  {c.title}
                </Typography>
                <Typography variant="caption" sx={{ color: o.accent, fontWeight: 800, flexShrink: 0 }}>
                  {o.label}
                </Typography>
              </Box>
              <Box sx={{ p: 2, display: "grid", gap: 1 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
                  <Chip size="small" color={STATE_COLOR[c.state]} label={CAMPAIGN_STATE_LABELS[c.state]} />
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {fa(c.items.length)} محصول، تا {fa(max)}٪ تخفیف
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {when(c.startsAt)} تا {when(c.endsAt)}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  {c.items.slice(0, 4).map((i) => i.name).join("، ")}
                  {c.items.length > 4 ? ` و ${fa(c.items.length - 4)} محصول دیگر` : ""}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                  <Button size="small" variant="outlined" startIcon={<EditOutlined />} onClick={() => edit(c)} aria-label={`ویرایش ${c.title}`}>
                    ویرایش
                  </Button>
                  <Button size="small" color="error" startIcon={<DeleteOutlineRounded />} onClick={() => void remove(c)} aria-label={`حذف ${c.title}`}>
                    حذف
                  </Button>
                </Stack>
              </Box>
            </Paper>
          );
        })}
      </Box>
      {form && (
        <CampaignDialog
          storeId={storeId}
          initial={form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            void load();
          }}
        />
      )}
    </Stack>
  );
}

function CampaignDialog({ storeId, initial, onClose, onSaved }: { storeId: string; initial: Form; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Form>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<{ id: string; name: string; price?: number }[]>([]);
  const [all, setAll] = useState("20");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const err = (k: string) => errors[k]?.[0];

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      searchProducts(storeId, search)
        .then((r) => live && setOptions(r.items))
        .catch(() => undefined);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [storeId, search]);

  const chosen = useMemo(() => new Set(f.lines.map((l) => l.productId)), [f.lines]);
  const quick = (days: number) => {
    const now = new Date();
    now.setSeconds(0, 0);
    setF((x) => ({ ...x, startsAt: toLocal(now.toISOString()), endsAt: toLocal(new Date(now.getTime() + days * 86_400_000).toISOString()) }));
  };

  async function save() {
    setBusy(true);
    setErrors({});
    setFailure(null);
    const body = { title: f.title, occasion: f.occasion, startsAt: fromLocal(f.startsAt), endsAt: fromLocal(f.endsAt), active: f.active, items: f.lines.map((l) => ({ productId: l.productId, percent: l.percent })) };
    try {
      if (f.id) await updateCampaign(storeId, f.id, body);
      else await createCampaign(storeId, body);
      onSaved();
    } catch (e) {
      if (e instanceof ValidationError) setErrors(e.fieldErrors);
      else setFailure(failText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="campaign-dialog-title">
      <DialogTitle id="campaign-dialog-title" sx={{ fontWeight: 800 }}>
        {f.id ? "ویرایش کمپین" : "پیشنهاد شگفت‌انگیز تازه"}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {failure && <Alert severity="error">{failure}</Alert>}
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }} id="occasion-label">
              مناسبت
            </Typography>
            <Box role="radiogroup" aria-labelledby="occasion-label" sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(4, 1fr)" } }}>
              {OCCASIONS.map((k) => {
                const o = OCCASION_INFO[k];
                const on = f.occasion === k;
                return (
                  <Box
                    key={k}
                    component="button"
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() =>
                      setF((x) => ({ ...x, occasion: k, title: !x.title || OCCASIONS.some((p) => OCCASION_INFO[p].title === x.title) ? o.title : x.title }))
                    }
                    sx={{ cursor: "pointer", border: 0, borderRadius: `${radius.md}px`, p: 1.5, bgcolor: o.bg, color: o.fg, font: "inherit", fontWeight: 800, textAlign: "start", outline: on ? `3px solid ${color.primary}` : "none", outlineOffset: 2, boxShadow: on ? 3 : 0, "&:focus-visible": { outline: `3px solid ${color.focus}` } }}
                  >
                    <Box component="span" sx={{ display: "block", color: o.accent, fontSize: 12 }}>
                      {on ? "✓ انتخاب شده" : "مناسبت"}
                    </Box>
                    {o.label}
                  </Box>
                );
              })}
            </Box>
          </Box>
          <TextField label="عنوان (روی بنر فروشگاه)" value={f.title} onChange={(e) => set("title", e.target.value)} error={!!err("title")} helperText={err("title") ?? "مثلاً «پیشنهاد شگفت‌انگیز یلدا»"} slotProps={{ htmlInput: { maxLength: 60 } }} />
          <Box>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <TextField label="شروع" type="datetime-local" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} error={!!err("startsAt")} helperText={err("startsAt") ?? " "} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
              <TextField label="پایان" type="datetime-local" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} error={!!err("endsAt")} helperText={err("endsAt") ?? " "} slotProps={{ inputLabel: { shrink: true } }} fullWidth />
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>
                از همین حالا به مدت:
              </Typography>
              {[1, 3, 7].map((d) => (
                <Chip key={d} label={d === 1 ? "۲۴ ساعت" : `${fa(d)} روز`} size="small" onClick={() => quick(d)} variant="outlined" />
              ))}
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
              محصولات و درصد تخفیف
            </Typography>
            <Autocomplete
              options={options.filter((o) => !chosen.has(o.id))}
              getOptionLabel={(o) => o.name}
              onInputChange={(_, v) => setSearch(v)}
              filterOptions={(x) => x}
              value={null}
              onChange={(_, o) => o && setF((x) => ({ ...x, lines: [...x.lines, { productId: o.id, name: o.name, price: o.price ?? null, percent: all || "20" }] }))}
              renderInput={(params) => <TextField {...params} label="افزودن محصول (جست‌وجو با نام)" error={!!err("items")} helperText={err("items") ?? " "} />}
              noOptionsText="محصولی پیدا نشد"
              blurOnSelect
              clearOnBlur
            />
            {f.lines.length > 1 && (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
                <TextField size="small" label="تخفیف همه" value={all} onChange={(e) => setAll(e.target.value)} sx={{ width: 130 }} slotProps={{ input: { endAdornment: <InputAdornment position="end">٪</InputAdornment> }, htmlInput: { inputMode: "numeric" } }} />
                <Button size="small" onClick={() => setF((x) => ({ ...x, lines: x.lines.map((l) => ({ ...l, percent: all })) }))}>
                  اعمال روی همه
                </Button>
              </Stack>
            )}
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1, gridTemplateColumns: "minmax(0,1fr)" }} aria-label="محصولات کمپین">
              {f.lines.map((l, i) => {
                const pct = Number(l.percent.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
                const ok = Number.isInteger(pct) && pct >= 1 && pct <= MAX_DEAL_PERCENT;
                return (
                  <Paper component="li" key={l.productId} variant="outlined" sx={{ p: 1.25, display: "flex", alignItems: "center", gap: 1.5, borderRadius: `${radius.md}px` }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700 }} noWrap>
                        {l.name}
                      </Typography>
                      {l.price !== null && ok && (
                        <Typography variant="caption" color="text.secondary">
                          <del>{toman(l.price)}</del> ← <strong style={{ color: "#be123c" }}>{toman(dealPrice(l.price, pct))}</strong>
                        </Typography>
                      )}
                    </Box>
                    <TextField
                      size="small"
                      label="تخفیف"
                      value={l.percent}
                      onChange={(e) => setF((x) => ({ ...x, lines: x.lines.map((y, j) => (j === i ? { ...y, percent: e.target.value } : y)) }))}
                      error={!ok || !!err(`items.${i}.percent`)}
                      sx={{ width: 110, flexShrink: 0 }}
                      slotProps={{ input: { endAdornment: <InputAdornment position="end">٪</InputAdornment> }, htmlInput: { inputMode: "numeric", "aria-label": `درصد تخفیف ${l.name}` } }}
                    />
                    <IconButton aria-label={`برداشتن ${l.name}`} onClick={() => setF((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))}>
                      <CloseRounded />
                    </IconButton>
                  </Paper>
                );
              })}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
              قیمت تخفیفی رو به پایین و به هزار تومان گرد می‌شود. برای محصولاتی که چند مدل دارند، تخفیف روی همهٔ مدل‌ها اعمال می‌شود.
            </Typography>
          </Box>
          <FormControlLabel control={<Switch checked={f.active} onChange={(e) => set("active", e.target.checked)} />} label="فعال (اگر خاموش باشد در زمان تعیین‌شده هم اجرا نمی‌شود)" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>
          انصراف
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>
          {busy ? "در حال ذخیره…" : "ذخیرهٔ کمپین"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

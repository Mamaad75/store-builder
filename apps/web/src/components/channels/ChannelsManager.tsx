"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { connectChannel, disconnectChannel, getChannels, type ChannelCard } from "@/client/api";
import { failText } from "@/components/orders/labels";

/** Torob's own registration page for shops (given by the platform owner, 2026-12-08). Opens in a new tab. */
const TOROB_SELLER_REGISTER_URL = "https://torob.com/sell/register/";

const fa = (n: number) => n.toLocaleString("fa-IR");

/**
 * The store's sales channels: one card per channel. A channel receives nothing until the merchant presses «اتصال» here (and stops when
 * they press «قطع اتصال»). Torob is available now; Emalls, Digikala and Basalam are shown as coming soon.
 */
export default function ChannelsManager({ storeId }: { storeId: string }) {
  const [cards, setCards] = useState<ChannelCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ card: ChannelCard; action: "connect" | "disconnect" } | null>(null);

  useEffect(() => {
    getChannels(storeId)
      .then((v) => setCards(v.channels))
      .catch((e) => setError(failText(e)));
  }, [storeId]);

  async function run() {
    if (!confirm) return;
    const { card, action } = confirm;
    setConfirm(null);
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const v = action === "connect" ? await connectChannel(storeId, card.key) : await disconnectChannel(storeId, card.key);
      setCards(v.channels);
      setDone(action === "connect" ? `فروشگاه به ${card.name} وصل شد.` : `اتصال ${card.name} قطع شد.`);
    } catch (e) {
      setError(e instanceof ValidationError ? (Object.values(e.fieldErrors).flat()[0] ?? e.message) : failText(e));
    } finally {
      setBusy(false);
    }
  }

  if (!cards) return error ? <Alert severity="error">{error}</Alert> : <Typography color="text.secondary">در حال بارگذاری…</Typography>;
  return (
    <Box sx={{ display: "grid", gap: 2, maxWidth: 820 }}>
      {error && <Alert severity="error" data-testid="channels-error">{error}</Alert>}
      {done && <Alert severity="success" data-testid="channels-done">{done}</Alert>}
      {cards.map((card) => (
        <Paper key={card.key} variant="outlined" sx={{ p: 2, display: "grid", gap: 1.5, opacity: card.available ? 1 : 0.7 }} data-testid={`channel-${card.key}`}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography sx={{ fontWeight: 700, fontSize: "1.05rem" }}>{card.name}</Typography>
            {!card.available ? (
              <Chip size="small" label="به‌زودی" />
            ) : card.connected ? (
              <Chip size="small" color="success" label="وصل است" />
            ) : (
              <Chip size="small" variant="outlined" label="وصل نیست" />
            )}
            <Box sx={{ flex: 1 }} />
            {card.available &&
              (card.connected ? (
                <Button color="error" variant="outlined" disabled={busy} onClick={() => setConfirm({ card, action: "disconnect" })}>قطع اتصال</Button>
              ) : (
                <Button variant="contained" disabled={busy} onClick={() => setConfirm({ card, action: "connect" })}>اتصال به {card.name}</Button>
              ))}
          </Box>
          <Typography variant="body2" color="text.secondary">{card.description}</Typography>
          {card.connected && card.connectedAt && (
            <Typography variant="body2" color="text.secondary">وصل‌شده از {new Date(card.connectedAt).toLocaleDateString("fa-IR")}</Typography>
          )}
          {card.torob && <TorobDetails torob={card.torob} connected={card.connected} />}
        </Paper>
      ))}
      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirm?.action === "connect" ? `اتصال به ${confirm.card.name}` : `قطع اتصال ${confirm?.card.name ?? ""}`}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirm?.action === "connect"
              ? `پس از اتصال، ${confirm.card.name} می‌تواند محصولات منتشرشده‌ی فروشگاه (نام، قیمت، موجودی، تصویر و لینک) را بخواند و در نتایج خود نشان دهد.`
              : `پس از قطع اتصال، ${confirm?.card.name ?? ""} دیگر محصولی از فروشگاه دریافت نمی‌کند و محصولات به‌مرور از نتایج آن حذف می‌شوند.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>انصراف</Button>
          <Button variant="contained" color={confirm?.action === "disconnect" ? "error" : "primary"} onClick={run} data-testid="channel-confirm">
            {confirm?.action === "connect" ? "اتصال" : "قطع اتصال"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function TorobDetails({ torob, connected }: { torob: NonNullable<ChannelCard["torob"]>; connected: boolean }) {
  const r = torob.readiness;
  const list = (names: string[]) => (names.length > 8 ? `${names.slice(0, 8).join("، ")} و ${fa(names.length - 8)} محصول دیگر` : names.join("، "));
  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      <Typography sx={{ fontWeight: 600 }}>آمادگی برای ترب</Typography>
      {!r.published ? (
        <Alert severity="warning">فروشگاه هنوز منتشر نشده است؛ ترب فقط محصولات فروشگاه منتشرشده را می‌بیند.</Alert>
      ) : (
        <Typography variant="body2">
          {fa(r.products)} محصول منتشرشده؛ ترب {fa(r.items)} کالا دریافت می‌کند (هر تنوع یک کالا).
        </Typography>
      )}
      {r.withoutImage.length > 0 && <Alert severity="warning">{fa(r.withoutImage.length)} محصول تصویر ندارد و ترب آن را نشان نمی‌دهد: {list(r.withoutImage)}</Alert>}
      {r.smallImage.length > 0 && <Alert severity="warning">تصویر {fa(r.smallImage.length)} محصول کوچک‌تر از ۶۰۰×۶۰۰ پیکسل است و ترب آن را نشان نمی‌دهد: {list(r.smallImage)}</Alert>}
      <TorobSteps connected={connected} apiUrl={torob.apiUrl} />
    </Box>
  );
}

/**
 * Torob shows a shop only after its owner registers it on Torob themselves (Torob's support, 2026-12-08: the platform cannot register a
 * shop for the merchant). So the card walks the merchant through it: connect here, register on Torob with the store's address, then
 * Torob reads the products by itself.
 */
function TorobSteps({ connected, apiUrl }: { connected: boolean; apiUrl: string | null }) {
  const storeUrl = apiUrl ? apiUrl.replace(/\/torob_api\/v3\/products$/, "") : null;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!storeUrl) return;
    try {
      await navigator.clipboard.writeText(storeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard refused: the address is on screen to copy by hand */
    }
  };
  const step = (n: string, done: boolean, title: string, body: React.ReactNode) => (
    <Box component="li" sx={{ display: "grid", gridTemplateColumns: "28px 1fr", gap: 1, alignItems: "start" }}>
      <Box sx={{ width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, bgcolor: done ? "success.main" : "action.selected", color: done ? "#fff" : "text.primary" }}>{done ? "✓" : n}</Box>
      <Box>
        <Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>{title}</Typography>
        <Box sx={{ color: "text.secondary", fontSize: 14, lineHeight: 1.9 }}>{body}</Box>
      </Box>
    </Box>
  );
  return (
    <Box data-testid="torob-steps" sx={{ display: "grid", gap: 1 }}>
      <Typography sx={{ fontWeight: 600 }}>مراحل نمایش محصولات در ترب</Typography>
      <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gap: 1.5 }}>
        {step("۱", connected, "اتصال به ترب در همین صفحه", connected ? "انجام شد؛ ترب اجازه دارد محصولات منتشرشده‌ی فروشگاه را بخواند." : "دکمه‌ی «اتصال به ترب» را بزنید.")}
        {step(
          "۲",
          false,
          "ثبت‌نام فروشگاه در ترب (توسط خود شما)",
          <>
            در صفحه‌ی ثبت‌نام فروشندگان ترب ثبت‌نام کنید و نام فروشگاه، شماره‌ی تماس و نشانی فروشگاه را وارد کنید. ترب فقط فروشگاهی را نشان می‌دهد که صاحبش خودش ثبت‌نام کرده باشد؛ این مرحله را سایت‌ساز نمی‌تواند به جای شما انجام دهد.
            <Box sx={{ mt: 0.75 }}>
              <Button size="small" variant="contained" href={TOROB_SELLER_REGISTER_URL} target="_blank" rel="noopener noreferrer" data-testid="torob-register">
                ثبت‌نام فروشگاه در ترب
              </Button>
            </Box>
            {storeUrl && (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.75, flexWrap: "wrap" }}>
                <Typography component="span" sx={{ fontSize: 13 }}>نشانی فروشگاه برای ثبت در ترب:</Typography>
                <Box component="code" dir="ltr" sx={{ px: 1, py: 0.25, borderRadius: 1, bgcolor: "action.hover", color: "text.primary", wordBreak: "break-all" }}>{storeUrl}</Box>
                <Button size="small" variant="outlined" onClick={copy}>{copied ? "کپی شد" : "کپی"}</Button>
              </Box>
            )}
          </>,
        )}
        {step(
          "۳",
          false,
          "دریافت خودکار محصولات",
          <>
            پس از تأیید ثبت‌نام، ترب محصولات را خودش و به‌روز از نشانی زیر می‌خواند؛ کار دیگری لازم نیست.
            {apiUrl && <Box component="code" dir="ltr" sx={{ display: "block", mt: 0.5, wordBreak: "break-all", color: "text.primary" }}>{apiUrl}</Box>}
          </>,
        )}
      </Box>
    </Box>
  );
}

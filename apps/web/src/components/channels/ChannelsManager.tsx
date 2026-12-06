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
      {connected && (
        <Alert severity="info">
          ترب فروشگاه‌های سایت‌ساز را خودکار می‌شناسد و محصولات را از این نشانی می‌خواند؛ برای ثبت فروشگاه کافی است در پنل فروشندگان ترب نشانی فروشگاه را ثبت کنید.
          {torob.apiUrl && (
            <Box component="code" dir="ltr" sx={{ display: "block", mt: 0.5, wordBreak: "break-all" }}>{torob.apiUrl}</Box>
          )}
        </Alert>
      )}
    </Box>
  );
}

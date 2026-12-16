"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CallOutlined from "@mui/icons-material/CallOutlined";
import SmsOutlined from "@mui/icons-material/SmsOutlined";
import PersonOutline from "@mui/icons-material/PersonOutlined";
import PersonOffOutlined from "@mui/icons-material/PersonOffOutlined";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import ShoppingCartOutlined from "@mui/icons-material/ShoppingCartOutlined";
import { isStorableMediaKey } from "@store-builder/shared/lib/storage/variants";
import { starterAssetForKey } from "@store-builder/shared/lib/storage/keys";
import type { AbandonedCart, AbandonedCartList } from "@store-builder/shared/modules/orders/abandoned";
import { getAbandonedCarts } from "@/client/api";
import { useStoreAttention } from "@/components/admin/StoreAttention";
import { TextLink } from "@/components/NextLinks";
import { color, radius } from "@/theme/tokens";
import { date, failText, toman } from "./labels";

const fa = (n: number) => n.toLocaleString("fa-IR");

/** "۲ ساعت پیش", "۳ روز پیش". */
export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${fa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${fa(h)} ساعت پیش`;
  return `${fa(Math.floor(h / 24))} روز پیش`;
}

/** +989121234567 -> 09121234567 (how merchants write and dial it). */
export const localPhone = (e164: string) => e164.replace(/^\+98/, "0");

/**
 * Abandoned carts: carts with products nobody touched for an hour, in the last week. Signed-in shoppers can be called or sent an SMS from
 * the merchant's own phone; a guest's cart carries no contact details. Reading it refreshes the menu badge too.
 */
export default function AbandonedCarts({ storeId, mediaBase }: { storeId: string; mediaBase: string | null }) {
  const [data, setData] = useState<AbandonedCartList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { refresh } = useStoreAttention();

  const fetchCarts = useCallback(
    () =>
      getAbandonedCarts(storeId)
        .then((d) => {
          setData(d);
          setError(null);
          refresh(); // the menu badge follows what is on screen
        })
        .catch((e) => setError(failText(e)))
        .finally(() => setLoading(false)),
    [storeId, refresh],
  );
  useEffect(() => {
    void fetchCarts();
  }, [fetchCarts]);
  const load = () => {
    setLoading(true);
    void fetchCarts();
  };

  const imageUrl = (key: string | null) => {
    if (!key || !isStorableMediaKey(key)) return null;
    const starter = starterAssetForKey(key);
    if (starter) return starter.path;
    return mediaBase ? `${mediaBase}/${key}` : null;
  };

  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }} data-testid="abandoned-carts">
      <Alert severity="info" icon={<ShoppingCartOutlined />}>
        سبدهایی که محصول دارند و خریدار {data ? fa(data.afterMinutes / 60) : "۱"} ساعت است به آن‌ها سر نزده، در {data ? fa(data.windowDays) : "۷"} روز گذشته. با ثبت سفارش، سبد خالی
        می‌شود و از این فهرست بیرون می‌رود. سبد خریداران مهمان اطلاعات تماس ندارد؛ با خریدارانی که وارد حساب شده‌اند می‌توانید تماس بگیرید.
      </Alert>

      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" } }}>
        <Stat label="سبد رها شده" value={data ? fa(data.total) : null} />
        <Stat label="ارزش محصولات این سبدها" value={data ? toman(data.totalValue) : null} />
        <Stat label="با اطلاعات تماس" value={data ? fa(data.withContact) : null} />
      </Box>

      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 800 }}>
          سبدها
        </Typography>
        <Button size="small" startIcon={<RefreshRounded />} onClick={load} disabled={loading}>
          به‌روزرسانی
        </Button>
      </Stack>

      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
      {loading && !data && (
        <Stack spacing={1.5} aria-hidden>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rounded" height={120} />
          ))}
        </Stack>
      )}
      {data && data.carts.length === 0 && (
        <Paper variant="outlined" sx={{ p: 4, textAlign: "center", borderRadius: `${radius.lg}px` }} data-testid="abandoned-empty">
          <ShoppingCartOutlined sx={{ fontSize: 40, color: color.textMuted }} aria-hidden />
          <Typography sx={{ fontWeight: 700, mt: 1 }}>سبد رها شده‌ای نیست</Typography>
          <Typography variant="body2" color="text.secondary">
            هر سبدی که بیش از یک ساعت بدون سفارش بماند این‌جا نمایش داده می‌شود.
          </Typography>
        </Paper>
      )}
      {data && data.carts.length > 0 && (
        <Stack component="ul" spacing={1.5} sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="سبدهای رها شده">
          {data.carts.map((c) => (
            <CartCard key={c.id} cart={c} imageUrl={imageUrl} storeId={storeId} />
          ))}
          {data.total > data.carts.length && (
            <Typography variant="body2" color="text.secondary" component="li">
              {fa(data.carts.length)} سبد تازه‌تر از {fa(data.total)} سبد نمایش داده شد.
            </Typography>
          )}
        </Stack>
      )}
    </Box>
  );
}

function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: `${radius.lg}px`, bgcolor: color.surfaceTint, borderColor: color.borderTint }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontWeight: 800, fontSize: 22, mt: 0.5 }}>{value ?? <Skeleton width={80} />}</Typography>
    </Paper>
  );
}

function CartCard({ cart: c, imageUrl, storeId }: { cart: AbandonedCart; imageUrl: (key: string | null) => string | null; storeId: string }) {
  const phone = c.customer ? localPhone(c.customer.phone) : null;
  return (
    <Paper component="li" variant="outlined" data-testid="abandoned-cart" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: `${radius.lg}px` }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
          <Avatar sx={{ bgcolor: c.customer ? color.primarySoft : color.surfaceMuted, color: c.customer ? color.primary : color.textSecondary }}>
            {c.customer ? <PersonOutline /> : <PersonOffOutlined />}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            {c.customer ? (
              <>
                <Typography sx={{ fontWeight: 800 }} noWrap>
                  {c.customer.name || "مشتری بدون نام"}
                </Typography>
                <Typography variant="body2" color="text.secondary" dir="ltr" sx={{ textAlign: "end" }}>
                  {phone}
                </Typography>
              </>
            ) : (
              <>
                <Typography sx={{ fontWeight: 800 }}>خریدار مهمان</Typography>
                <Typography variant="body2" color="text.secondary">
                  بدون اطلاعات تماس
                </Typography>
              </>
            )}
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
          <Chip size="small" label={ago(c.lastActivityAt)} title={`آخرین فعالیت: ${date(c.lastActivityAt)}`} />
          <Typography sx={{ fontWeight: 800 }}>{toman(c.subtotal)}</Typography>
        </Stack>
      </Stack>

      <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1.5, p: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1 }} aria-label="محصولات سبد">
        {c.lines.map((l, i) => {
          const src = imageUrl(l.imageKey);
          return (
            <Box component="li" key={`${l.productId}-${i}`} sx={{ display: "flex", gap: 1.25, alignItems: "center" }}>
              <Avatar variant="rounded" src={src ?? undefined} alt="" sx={{ width: 44, height: 44, borderRadius: `${radius.sm}px`, bgcolor: color.surfaceMuted, color: color.textMuted }}>
                <ShoppingCartOutlined fontSize="small" />
              </Avatar>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                  <TextLink href={`/dashboard/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(l.productId)}`}>{l.name}</TextLink>
                </Typography>
                {(l.variant || !l.available) && (
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mt: 0.25 }}>
                    {l.variant && (
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {l.variant}
                      </Typography>
                    )}
                    {!l.available && <Chip size="small" label="غیرفعال" title="این محصول الان در فروشگاه فروخته نمی‌شود" sx={{ height: 20, fontSize: 11.5 }} />}
                  </Stack>
                )}
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                {fa(l.quantity)} × {toman(l.unitPrice)}
              </Typography>
            </Box>
          );
        })}
      </Box>

      {phone && (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: "wrap", rowGap: 1 }}>
          <Button size="small" variant="outlined" href={`tel:${phone}`} startIcon={<CallOutlined />} aria-label={`تماس با ${c.customer?.name || phone}`}>
            تماس
          </Button>
          <Button size="small" variant="outlined" href={`sms:${phone}`} startIcon={<SmsOutlined />} aria-label={`پیامک به ${c.customer?.name || phone}`}>
            پیامک از گوشی شما
          </Button>
        </Stack>
      )}
    </Paper>
  );
}

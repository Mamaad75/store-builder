import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import StorefrontIcon from "@mui/icons-material/Storefront";
import { RouterBridge } from "@/client/nav";
import { TextLink } from "@/components/NextLinks";
import SkipLink from "@/components/SkipLink";
import { assertPlatformHost } from "@/lib/host-guard";
import ThemeRegistry from "@/theme/ThemeRegistry";
import { color, gradient, palette, radius, shadow } from "@/theme/tokens";

const BENEFITS = ["قالب فارسی و راست‌چین، آماده برای موبایل", "پرداخت آنلاین، کارت‌به‌کارت و پرداخت در محل", "ارسال، سفارش‌ها و گزارش فروش در یک داشبورد"];

/**
 * Sign-in, sign-up and account recovery: the form on one side, the brand panel on the other (desktop only; on phones the form is
 * the whole page). The brand panel is decorative support text, not a landmark of its own.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  await assertPlatformHost(); // login/registration are platform-only
  return (
    <ThemeRegistry>
      <RouterBridge />
      <SkipLink />
      <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) minmax(0, 1fr)" }, bgcolor: color.background }}>
        <Stack sx={{ px: { xs: 2, sm: 4, md: 6 }, py: { xs: 2.5, md: 4 }, minHeight: "100vh" }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Box component="a" href="/" aria-label="سایت‌ساز فروشگاهی، صفحه‌ی اصلی" sx={{ display: "flex", alignItems: "center", gap: 1.25, textDecoration: "none", color: color.text, borderRadius: `${radius.sm}px`, "&:focus-visible": { outline: `3px solid ${color.focus}`, outlineOffset: 2 } }}>
              <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: `${radius.sm + 2}px`, display: "grid", placeItems: "center", color: "#fff", background: gradient.brand, boxShadow: shadow.brand }}>
                <StorefrontIcon fontSize="small" />
              </Box>
              <Typography component="span" sx={{ fontWeight: 800, fontSize: 17 }}>
                سایت‌ساز فروشگاهی
              </Typography>
            </Box>
            <TextLink href="/" sx={{ fontSize: 14 }}>
              بازگشت به صفحه‌ی اصلی
            </TextLink>
          </Stack>
          <Box component="main" id="main" sx={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", py: { xs: 4, md: 6 } }}>
            <Box sx={{ width: "100%", maxWidth: 420 }}>{children}</Box>
          </Box>
          <Stack direction="row" spacing={2} sx={{ justifyContent: "center", color: color.textSecondary, fontSize: 13 }} component="nav" aria-label="پیوندهای پایین صفحه">
            <TextLink href="/terms" sx={{ fontSize: 13, fontWeight: 500, color: color.textSecondary }}>
              شرایط استفاده
            </TextLink>
            <TextLink href="/privacy" sx={{ fontSize: 13, fontWeight: 500, color: color.textSecondary }}>
              حریم خصوصی
            </TextLink>
          </Stack>
        </Stack>

        <Box
          sx={{
            display: { xs: "none", md: "flex" },
            position: "relative",
            overflow: "hidden",
            m: 1.5,
            borderRadius: `${radius.xl}px`,
            background: gradient.brandDeep,
            color: color.textInverse,
            flexDirection: "column",
            justifyContent: "center",
            px: { md: 6, lg: 8 },
            py: 6,
          }}
        >
          <Box aria-hidden sx={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
          <Box aria-hidden sx={{ position: "absolute", width: 460, height: 460, borderRadius: "50%", insetInlineStart: -140, bottom: -180, background: `radial-gradient(closest-side, ${palette.turquoise[500]}55, transparent)` }} />
          <Stack spacing={3} sx={{ position: "relative", maxWidth: 480 }}>
            <Typography sx={{ fontFamily: "inherit", fontWeight: 900, fontSize: { md: 30, lg: 36 }, lineHeight: 1.5 }}>از ایده تا اولین فروش، در یک داشبورد فارسی</Typography>
            <Stack component="ul" spacing={1.5} sx={{ listStyle: "none", p: 0, m: 0 }}>
              {BENEFITS.map((b) => (
                <Stack key={b} component="li" direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                  <CheckCircleIcon aria-hidden sx={{ color: palette.turquoise[100], fontSize: 22 }} />
                  <Typography sx={{ color: palette.indigo[50], fontSize: 16 }}>{b}</Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>
          <Box aria-hidden sx={{ position: "relative", mt: 6, height: 260 }}>
            {[
              { key: "dookht", sx: { insetInlineEnd: "8%", top: 0, transform: "rotate(-4deg)", zIndex: 1 } },
              { key: "sormeh", sx: { insetInlineStart: "4%", top: 50, transform: "rotate(5deg)", zIndex: 2 } },
              { key: "bazaar", sx: { insetInlineEnd: "22%", top: 95, zIndex: 3 } },
            ].map((t) => (
              <Box
                key={t.key}
                component="img"
                src={`/theme-demos/${t.key}-layout.webp`}
                alt=""
                width={640}
                height={400}
                loading="lazy"
                decoding="async"
                sx={{ position: "absolute", width: "58%", height: "auto", borderRadius: `${radius.md}px`, boxShadow: "0 24px 50px rgba(15,23,42,0.35)", border: "4px solid rgba(255,255,255,0.9)", ...t.sx }}
              />
            ))}
          </Box>
        </Box>
      </Box>
    </ThemeRegistry>
  );
}

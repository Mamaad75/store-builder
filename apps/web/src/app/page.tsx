import type { Metadata } from "next";
import Box from "@mui/material/Box";
import { LandingHeader, LandingSections } from "@/components/landing/Landing";
import SiteFooter from "@/components/SiteFooter";
import SkipLink from "@/components/SkipLink";
import { getCurrentUser } from "@/modules/auth/session";
import ThemeRegistry from "@/theme/ThemeRegistry";
import { PLATFORM_ICONS } from "@/components/brand/BrandLogo";

export const metadata: Metadata = {
  title: { absolute: "آنی‌شاپ | کسب و کارت از اینجا شروع میشه" },
  icons: PLATFORM_ICONS,
  description: "فروشگاه اینترنتی خود را بدون نیاز به برنامه‌نویسی بسازید: قالب فارسی، پرداخت آنلاین و کارت‌به‌کارت، ارسال و مدیریت سفارش در یک داشبورد.",
  robots: { index: true, follow: true },
  // eNamad domain-ownership check for onyshop.ir itself (owner request 2026-12-21, "افزودن متاتگ در صفحه اصلی"): the code is public by design.
  other: { enamad: "7628648" },
};

/**
 * Landing page of the platform host. Store hosts never reach it: the proxy rewrites them to the storefront.
 * A visitor with a session cookie is checked with the API (auth(): no cookie = no request) and sees a way back to the dashboard
 * instead of the sign-in buttons. That makes the page per-request; for visitors without a cookie it costs nothing extra.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  const visitor = user ? { name: user.name } : null;
  return (
    <ThemeRegistry>
      <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <SkipLink />
        <LandingHeader user={visitor} />
        <Box component="main" id="main" data-page="platform-landing" sx={{ flexGrow: 1 }}>
          <LandingSections user={visitor} />
        </Box>
        <SiteFooter />
      </Box>
    </ThemeRegistry>
  );
}

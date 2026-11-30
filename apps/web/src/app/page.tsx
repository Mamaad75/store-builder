import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Landing from "@/components/landing/Landing";
import SiteFooter from "@/components/SiteFooter";
import SkipLink from "@/components/SkipLink";
import { getCurrentUser } from "@/modules/auth/session";
import ThemeRegistry from "@/theme/ThemeRegistry";

export const metadata: Metadata = {
  title: { absolute: "سایت‌ساز فروشگاهی | فروشگاه اینترنتی خود را بسازید" },
  description: "فروشگاه اینترنتی خود را بدون نیاز به برنامه‌نویسی بسازید: قالب فارسی، پرداخت آنلاین و کارت‌به‌کارت، ارسال و مدیریت سفارش در یک داشبورد.",
  robots: { index: true, follow: true },
};

/**
 * Landing page of the platform host. Store hosts never reach it: the proxy rewrites them to the storefront.
 * A visitor with a session cookie is checked with the API (auth(): no cookie = no request) and sees a way back to the dashboard
 * instead of the sign-in buttons. That makes the page per-request; for visitors without a cookie it costs nothing extra.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <ThemeRegistry>
      <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <SkipLink />
        <Landing user={user ? { name: user.name } : null} />
        <SiteFooter />
      </Box>
    </ThemeRegistry>
  );
}

import type { Metadata } from "next";
import { PLATFORM_ICONS } from "@/components/brand/BrandLogo";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import { RouterBridge } from "@/client/nav";
import DashboardTopBar from "@/components/DashboardTopBar";
import SkipLink from "@/components/SkipLink";
import ThemeRegistry from "@/theme/ThemeRegistry";
import { assertPlatformHost } from "@/lib/host-guard";
import { requireUser } from "@/modules/auth/session";

// Per-request: always evaluates the session on the server.
export const dynamic = "force-dynamic";

// The application is never indexed (it also sits behind a login).
export const metadata: Metadata = { robots: { index: false, follow: false }, icons: PLATFORM_ICONS };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await assertPlatformHost(); // never through a store host
  const user = await requireUser();
  return (
    <ThemeRegistry>
      <RouterBridge />
      <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
        <SkipLink />
        <DashboardTopBar name={user.name} username={user.username} />
        <Box component="main" id="main">
          {children}
        </Box>
      </Box>
    </ThemeRegistry>
  );
}

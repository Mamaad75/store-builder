"use client";

import { usePathname } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import StorefrontRounded from "@mui/icons-material/StorefrontRounded";
import AccountMenu from "@/components/AccountMenu";
import { TextLink } from "@/components/NextLinks";
import { color, gradient } from "@/theme/tokens";

/** A store's admin area (/dashboard/stores/<id>/…, not the "new store" form) has its own sidebar, which carries the account menu. */
export const isStoreAdminPath = (p: string) => /^\/dashboard\/stores\/(?!new(?:\/|$))[^/]+(?:\/|$)/.test(p);

/**
 * The platform bar of the dashboard pages that have no sidebar (my stores, account, new store): brand and account menu.
 * Inside a store's admin it renders nothing; the sidebar shows the same account menu instead.
 */
export default function DashboardTopBar({ name, username }: { name: string; username: string }) {
  const pathname = usePathname() ?? "";
  if (isStoreAdminPath(pathname)) return null;
  return (
    <AppBar data-print="hide" position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "rgba(255,255,255,0.92)", backdropFilter: "blur(8px)" }}>
      <Toolbar sx={{ minHeight: { xs: 56, sm: 64 }, gap: 1.5 }}>
        <TextLink href="/dashboard" underline="none" aria-label="سایت‌ساز فروشگاهی: فروشگاه‌های من" sx={{ display: "flex", alignItems: "center", gap: 1.25, color: "text.primary", flexGrow: 1, minWidth: 0 }}>
          <Box aria-hidden sx={{ width: 34, height: 34, borderRadius: 2, display: "grid", placeItems: "center", color: color.onPrimary, background: gradient.brand, flexShrink: 0 }}>
            <StorefrontRounded fontSize="small" />
          </Box>
          <Typography component="span" sx={{ fontWeight: 800, display: { xs: "none", sm: "block" } }}>
            سایت‌ساز فروشگاهی
          </Typography>
        </TextLink>
        <Box component="nav" aria-label="منوی حساب" sx={{ display: "flex", alignItems: "center", gap: { xs: 0.75, sm: 1.5 } }}>
          <TextLink href="/dashboard" underline="none" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, px: { xs: 1, sm: 1.5 }, py: 0.75, minHeight: 40, borderRadius: 99, fontWeight: 600, fontSize: 14, color: "text.primary", "&:hover": { bgcolor: "action.hover" } }}>
            <StorefrontOutlined fontSize="small" aria-hidden />
            <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
              فروشگاه‌ها
            </Box>
            <Box component="span" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", display: { xs: "inline", sm: "none" } }}>
              فروشگاه‌ها
            </Box>
          </TextLink>
          <AccountMenu name={name} username={username} />
        </Box>
      </Toolbar>
    </AppBar>
  );
}

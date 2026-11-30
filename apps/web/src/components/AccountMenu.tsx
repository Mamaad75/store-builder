"use client";

import { useId, useRef, useState } from "react";
import KeyboardArrowDownRounded from "@mui/icons-material/KeyboardArrowDownRounded";
import LogoutRounded from "@mui/icons-material/LogoutRounded";
import ManageAccountsOutlined from "@mui/icons-material/ManageAccountsOutlined";
import StorefrontOutlined from "@mui/icons-material/StorefrontOutlined";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { logoutAction } from "@/app/actions-auth";
import { color, gradient, radius, sidebar } from "@/theme/tokens";

/**
 * The signed-in person in the top bar: an avatar with their first letter and name (the name hides on phones, the avatar stays), opening a
 * menu with their stores, their account and sign-out. Sign-out is a real form post, so it works exactly as before.
 */
export default function AccountMenu({ name, username, variant = "bar" }: { name: string; username: string; variant?: "bar" | "sidebar" }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const logoutForm = useRef<HTMLFormElement>(null);
  const id = useId();
  const open = Boolean(anchor);
  const initial = [...name.trim()][0] ?? "?";
  const inSidebar = variant === "sidebar";
  return (
    <>
      {inSidebar ? (
        <ButtonBase
          onClick={(e) => setAnchor(e.currentTarget)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? `${id}-menu` : undefined}
          aria-label={`منوی حساب ${name} @${username}`}
          sx={{
            width: "100%",
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            p: 1,
            borderRadius: `${radius.md}px`,
            textAlign: "start",
            color: sidebar.text,
            bgcolor: open ? sidebar.active : "transparent",
            "&:hover": { bgcolor: sidebar.hover },
            "&.Mui-focusVisible": { outline: `3px solid ${sidebar.focus}`, outlineOffset: "-2px" },
          }}
        >
          <Avatar data-initial={initial} variant="rounded" sx={{ width: 40, height: 40, borderRadius: `${radius.sm + 2}px`, fontSize: 17, fontWeight: 800, color: color.onPrimary, background: gradient.brand, "&::after": { content: "attr(data-initial)" } }} aria-hidden>
          {/* empty content: without it MUI draws its default person icon next to the letter */}
          {""}
        </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography component="span" sx={{ display: "block", fontWeight: 800, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</Typography>
            <Typography component="span" dir="ltr" sx={{ display: "block", textAlign: "end", fontSize: 12.5, color: sidebar.textMuted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{username}</Typography>
          </Box>
          <KeyboardArrowDownRounded fontSize="small" aria-hidden sx={{ color: sidebar.textMuted, transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
        </ButtonBase>
      ) : (
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={`منوی حساب ${name}`}
        sx={{ display: "flex", alignItems: "center", gap: 1, ps: 0.5, pe: { xs: 0.5, sm: 1 }, py: 0.5, borderRadius: 99, border: 1, borderColor: "divider", bgcolor: open ? "action.selected" : "background.paper", minHeight: 40, "&:hover": { bgcolor: "action.hover" }, "&.Mui-focusVisible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 } }}
      >
        {/* the letter is generated content, not text: the button's visible text is only the name, which its accessible name contains (WCAG 2.5.3) */}
        <Avatar data-initial={initial} sx={{ width: 30, height: 30, fontSize: 15, fontWeight: 800, bgcolor: color.primarySoft, color: color.primaryActive, "&::after": { content: "attr(data-initial)" } }} aria-hidden>
          {/* empty content: without it MUI draws its default person icon next to the letter */}
          {""}
        </Avatar>
        <Typography component="span" sx={{ display: { xs: "none", sm: "block" }, maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 14, fontWeight: 600 }}>{name}</Typography>
        <KeyboardArrowDownRounded fontSize="small" aria-hidden sx={{ display: { xs: "none", sm: "block" }, color: "text.secondary", transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </ButtonBase>
      )}
      <Menu id={`${id}-menu`} anchorEl={anchor} open={open} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { mt: 1, minWidth: inSidebar ? 248 : 230, borderRadius: 3 } } }} transformOrigin={{ horizontal: inSidebar ? "right" : "left", vertical: "top" }} anchorOrigin={{ horizontal: inSidebar ? "right" : "left", vertical: "bottom" }}>
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{name}</Typography>
          <Typography variant="body2" color="text.secondary" dir="ltr" sx={{ textAlign: "start", overflowWrap: "anywhere" }}>@{username}</Typography>
        </Box>
        <Divider />
        <MenuItem component={Link} href="/dashboard" onClick={() => setAnchor(null)}>
          <ListItemIcon><StorefrontOutlined fontSize="small" /></ListItemIcon>
          <ListItemText>فروشگاه‌های من</ListItemText>
        </MenuItem>
        <MenuItem component={Link} href="/dashboard/account" onClick={() => setAnchor(null)}>
          <ListItemIcon><ManageAccountsOutlined fontSize="small" /></ListItemIcon>
          <ListItemText>حساب کاربری</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => logoutForm.current?.requestSubmit()} sx={{ color: "error.dark" }}>
          <ListItemIcon sx={{ color: "inherit" }}><LogoutRounded fontSize="small" /></ListItemIcon>
          <ListItemText>خروج از حساب</ListItemText>
        </MenuItem>
      </Menu>
      <form ref={logoutForm} action={logoutAction} hidden />
    </>
  );
}

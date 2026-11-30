"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { color, radius } from "@/theme/tokens";

export interface SettingsNavProps {
  /** Sections of the settings page itself (anchors). */
  sections: { id: string; label: string; icon: ReactNode }[];
  /** Related settings that live on their own pages (already filtered by the person's role). */
  related: { href: string; label: string; icon: ReactNode }[];
}

const itemSx = (active: boolean) => ({
  display: "flex",
  alignItems: "center",
  gap: 1.25,
  px: 1.25,
  py: 0.9,
  borderRadius: `${radius.sm + 2}px`,
  textDecoration: "none",
  fontSize: 14.5,
  fontWeight: active ? 700 : 500,
  color: active ? color.primary : color.textSecondary,
  bgcolor: active ? color.primarySoft : "transparent",
  whiteSpace: "nowrap" as const,
  "& svg": { fontSize: 19, color: active ? color.primary : color.textMuted },
  "&:hover": { bgcolor: active ? color.primarySoft : color.surfaceMuted, color: active ? color.primary : color.text },
  "&:focus-visible": { outline: `3px solid ${color.focus}`, outlineOffset: "2px" },
});

/**
 * The settings page's own table of contents: its sections (the one in view is highlighted while scrolling) and the related settings
 * pages. A sticky column on desktop; a horizontally scrolling row on phones.
 */
export default function SettingsNav({ sections, related }: SettingsNavProps) {
  const [current, setCurrent] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    if (els.length === 0 || typeof IntersectionObserver === "undefined") return;
    const visible = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : Number.POSITIVE_INFINITY);
        const top = [...visible.entries()].filter(([, y]) => Number.isFinite(y)).sort((a, b) => a[1] - b[1])[0];
        if (top) setCurrent(top[0]);
      },
      { rootMargin: "-80px 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  return (
    <Box
      component="nav"
      aria-label="بخش‌های تنظیمات"
      data-testid="settings-nav"
      sx={{
        position: { md: "sticky" },
        top: { md: 24 },
        bgcolor: color.surface,
        border: `1px solid ${color.border}`,
        borderRadius: `${radius.lg}px`,
        p: { xs: 1, md: 1.5 },
      }}
    >
      <Typography sx={{ display: { xs: "none", md: "block" }, px: 1.25, pb: 1, fontSize: 12.5, fontWeight: 700, color: color.textMuted }}>در این صفحه</Typography>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: { xs: "row", md: "column" }, gap: 0.25, overflowX: { xs: "auto", md: "visible" }, scrollbarWidth: "none" }}>
        {sections.map((s) => (
          <li key={s.id}>
            <Box component="a" href={`#${s.id}`} onClick={() => setCurrent(s.id)} aria-current={current === s.id ? "location" : undefined} sx={itemSx(current === s.id)}>
              {s.icon}
              {s.label}
            </Box>
          </li>
        ))}
      </Box>
      {related.length > 0 && (
        <Box sx={{ display: { xs: "none", md: "block" } }}>
          <Box sx={{ borderTop: `1px solid ${color.border}`, my: 1.25 }} />
          <Typography id="settings-related" sx={{ px: 1.25, pb: 1, fontSize: 12.5, fontWeight: 700, color: color.textMuted }}>
            تنظیمات دیگر
          </Typography>
          <Box component="ul" aria-labelledby="settings-related" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 0.25 }}>
            {related.map((r) => (
              <li key={r.href}>
                <Box component={Link} href={r.href} sx={itemSx(false)}>
                  {r.icon}
                  {r.label}
                </Box>
              </li>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}

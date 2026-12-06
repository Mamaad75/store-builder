import Box from "@mui/material/Box";

/** The platform's brand (docs/brand): name, slogan, palette. Only platform pages use it; a store shows its own name and logo. */
export const BRAND = {
  name: "آنی‌شاپ",
  latin: "ONY SHOP",
  slogan: "کسب و کارت از اینجا شروع میشه",
  primary: "#4F35E8",
  accent: "#C6FF4D",
  dark: "#151526",
} as const;

/** Browser-tab icon of the platform's own pages (store pages use the store's logo). */
export const PLATFORM_ICONS = { icon: [{ url: "/brand/onyshop-mark.svg", type: "image/svg+xml" }] };

/** The mark: a shopping bag with a start arrow (your business starts here) and a lime spark (آنی: instant). Same drawing as docs/brand. */
export function BrandMark({ size = 36, background = BRAND.primary }: { size?: number; background?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden focusable="false" style={{ flexShrink: 0, display: "block" }}>
      <rect width="120" height="120" rx="30" fill={background} />
      <path d="M30 52a6 6 0 0 1 6-6h48a6 6 0 0 1 6 6l-2.6 36a10 10 0 0 1-10 9.3H42.6a10 10 0 0 1-10-9.3z" fill="#fff" />
      <path d="M47 58V42a13 13 0 0 1 26 0v16" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M47 46.5V58M73 46.5V58" fill="none" stroke={background} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M54.5 66.5v16a2.4 2.4 0 0 0 3.7 2l12.6-8a2.4 2.4 0 0 0 0-4l-12.6-8a2.4 2.4 0 0 0-3.7 2z" fill={background} />
      <path d="M95 14c1.4 7.6 3.4 9.6 11 11-7.6 1.4-9.6 3.4-11 11-1.4-7.6-3.4-9.6-11-11 7.6-1.4 9.6-3.4 11-11z" fill={BRAND.accent} />
    </svg>
  );
}

/**
 * Mark + «آنی‌شاپ» (آنی dark, شاپ in the brand violet). `onDark` for dark backgrounds. The name is real text (screen readers, search),
 * in the site's Vazirmatn; `hideNameOnXs` keeps only the mark on narrow screens.
 */
export function BrandLogo({ size = 36, onDark = false, hideNameOnXs = false }: { size?: number; onDark?: boolean; hideNameOnXs?: boolean }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: `${Math.round(size * 0.3)}px` }}>
      <BrandMark size={size} />
      <Box
        component="span"
        sx={{ display: hideNameOnXs ? { xs: "none", sm: "inline" } : "inline", fontWeight: 900, fontSize: Math.round(size * 0.58), lineHeight: 1, letterSpacing: 0, whiteSpace: "nowrap" }}
      >
        <Box component="span" sx={{ color: onDark ? "#fff" : BRAND.dark }}>آنی‌</Box>
        <Box component="span" sx={{ color: onDark ? "#8C7BFF" : BRAND.primary }}>شاپ</Box>
      </Box>
    </Box>
  );
}

/**
 * Design tokens of the PLATFORM UI: landing, sign-in and sign-up, merchant dashboard, platform admin. Storefront themes have their own
 * tokens (src/templates/*) and never read these. Documented in docs/design-system.md; contrast is checked in design-tokens.test.ts.
 *
 * Brand idea: a calm, trustworthy Persian tool. Indigo (نیلی) carries actions and focus; Persian turquoise (فیروزه‌ای) is the
 * secondary colour, used for positive and "money in" moments; saffron (زعفرانی) is a small accent for highlights. Every colour that is
 * used for TEXT reaches 4.5:1 on white and on the page background (WCAG 2.2 AA); decorative colours are marked as such.
 */

export const palette = {
  /** Indigo — primary actions, links, focus ring, selected navigation. */
  indigo: { 50: "#eef2ff", 100: "#e0e7ff", 200: "#c7d2fe", 300: "#a5b4fc", 500: "#6366f1", 600: "#4f46e5", 700: "#4338ca", 800: "#3730a3", 900: "#312e81" },
  /** Violet — only inside the brand gradient (indigo 600 -> violet 600). */
  violet: { 600: "#7c3aed", 700: "#6d28d9" },
  /** Persian turquoise — secondary actions, paid/positive states, illustrations. */
  turquoise: { 50: "#f0fdfa", 100: "#ccfbf1", 500: "#14b8a6", 600: "#0d9488", 700: "#0f766e", 800: "#115e59" },
  /** Saffron — decorative accent (badges, highlights, stars). Never text on white: 600 is for icons/fills, 800 for text. */
  saffron: { 50: "#fffbeb", 100: "#fef3c7", 400: "#fbbf24", 500: "#f59e0b", 600: "#d97706", 800: "#92400e" },
  /** Slate — text, borders, surfaces. */
  slate: { 50: "#f8fafc", 100: "#f1f5f9", 200: "#e2e8f0", 300: "#cbd5e1", 400: "#94a3b8", 500: "#64748b", 600: "#475569", 700: "#334155", 800: "#1e293b", 900: "#0f172a" },
} as const;

/** Semantic roles. Components use these, not the raw palette. */
export const color = {
  primary: palette.indigo[600],
  primaryHover: palette.indigo[700],
  primaryActive: palette.indigo[800],
  primarySoft: palette.indigo[50],
  primaryBorder: palette.indigo[100],
  onPrimary: "#ffffff",

  secondary: palette.turquoise[700],
  secondaryHover: palette.turquoise[800],
  secondarySoft: palette.turquoise[50],
  onSecondary: "#ffffff",

  accent: palette.saffron[500], // decorative only
  accentSoft: palette.saffron[50],
  onAccentSoft: palette.saffron[800],

  text: palette.slate[900],
  textSecondary: palette.slate[600],
  textMuted: palette.slate[500], // large or non-essential text only (4.5:1 on white, ~4.3 on the page background)
  textDisabled: palette.slate[400],
  textInverse: "#ffffff",
  textInverseMuted: palette.slate[300],

  background: "#f7f8fa",
  surface: "#ffffff",
  surfaceMuted: palette.slate[50],
  surfaceInverse: palette.slate[900],
  border: "rgba(15, 23, 42, 0.08)",
  borderStrong: palette.slate[300],

  success: "#047857",
  successSoft: "#ecfdf5",
  warning: "#b45309",
  warningSoft: "#fffbeb",
  error: "#b91c1c",
  errorSoft: "#fef2f2",
  info: "#0369a1",
  infoSoft: "#f0f9ff",

  /** Keyboard focus outline (3px, offset 2px). Indigo 600: >= 3:1 against white and the page background (WCAG 1.4.11). */
  focus: palette.indigo[600],

  /** A faintly indigo surface for dashboard panels (overview, trends, empty states) and its border. */
  surfaceTint: "#fafbff",
  borderTint: "#d6dbf3",
  /** The platform super-admin badge (white text, 9:1). */
  superAdmin: "#7a2e00",
} as const;

/**
 * Data-visualisation series: distinct hues, each >= 3:1 against white (WCAG 1.4.11 for graphical objects). Charts always also show the
 * numbers as text, so colour is never the only carrier. The tooltip is dark with light series markers.
 */
export const chart = {
  indigo: palette.indigo[600],
  green: "#16a34a",
  turquoise: palette.turquoise[700],
  saffron: palette.saffron[600],
  violet: "#9333ea",
  cyan: "#0891b2",
  red: "#dc2626",
  track: palette.slate[200],
  trackTint: palette.indigo[200],
  grid: palette.slate[200],
  tooltipBg: palette.slate[900],
  tooltipMarker1: palette.indigo[300],
  tooltipMarker2: "#67e8f9",
} as const;

/** The store's publication badge: text, soft background, status dot. */
export const storeStatus = {
  DRAFT: { fg: palette.slate[600], bg: palette.slate[100], dot: palette.slate[400] },
  PUBLISHED: { fg: "#166534", bg: "#dcfce7", dot: "#16a34a" },
  UNPUBLISHED: { fg: palette.saffron[800], bg: palette.saffron[100], dot: palette.saffron[500] },
} as const;

/**
 * The store admin's dark sidebar (deep indigo, the brand at its darkest). Text colours reach 4.5:1 on `bg`; the active item uses the
 * primary colour as a filled icon tile, and the focus ring on the dark surface is white.
 */
export const sidebar = {
  bg: "#16163a",
  bgTop: "#1e1d4f",
  group: "rgba(255, 255, 255, 0.04)",
  groupBorder: "rgba(255, 255, 255, 0.06)",
  divider: "rgba(255, 255, 255, 0.08)",
  text: "#eef0ff",
  textMuted: "#b6b9dc",
  groupLabel: "#a5a8d6",
  hover: "rgba(255, 255, 255, 0.06)",
  active: "rgba(129, 140, 248, 0.18)",
  iconTile: "rgba(255, 255, 255, 0.07)",
  iconTileActive: palette.indigo[500],
  focus: "#ffffff",
} as const;

export const gradient = {
  brand: `linear-gradient(135deg, ${palette.indigo[600]} 0%, ${palette.violet[600]} 100%)`,
  brandDeep: `linear-gradient(135deg, ${palette.indigo[700]} 0%, ${palette.violet[700]} 100%)`,
  heroWash: `linear-gradient(180deg, ${palette.indigo[50]} 0%, #f7f8fa 70%)`,
} as const;

export const font = {
  /** Body and UI text. */
  body: '"Vazirmatn Variable", Vazirmatn, Tahoma, sans-serif',
  /** Headings and display text (self-hosted Estedad, already loaded by the root layout); falls back to the body face. */
  display: '"Estedad Variable", "Vazirmatn Variable", Vazirmatn, Tahoma, sans-serif',
} as const;

/**
 * Type scale (px / line height / weight). Persian script needs more line height than Latin: 1.9 for body text, 1.4–1.6 for headings.
 * `display` is the landing page's hero size; h1–h6 are the page and section headings everywhere else.
 */
export const type = {
  display: { size: 52, mobile: 34, lineHeight: 1.45, weight: 900 },
  h1: { size: 36, mobile: 28, lineHeight: 1.5, weight: 800 },
  h2: { size: 30, mobile: 24, lineHeight: 1.5, weight: 800 },
  h3: { size: 24, mobile: 20, lineHeight: 1.55, weight: 700 },
  h4: { size: 20, mobile: 18, lineHeight: 1.6, weight: 700 },
  h5: { size: 18, mobile: 17, lineHeight: 1.6, weight: 700 },
  h6: { size: 16, mobile: 16, lineHeight: 1.6, weight: 700 },
  body1: { size: 16, lineHeight: 1.9, weight: 400 },
  body2: { size: 14, lineHeight: 1.8, weight: 400 },
  caption: { size: 12, lineHeight: 1.7, weight: 400 },
  button: { size: 15, lineHeight: 1.6, weight: 600 },
} as const;

/** Corner radii (px). `pill` for primary marketing buttons and badges. */
export const radius = { xs: 6, sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** Elevation: soft, slate-tinted shadows (never pure black). */
export const shadow = {
  sm: "0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)",
  md: "0 8px 24px rgba(15, 23, 42, 0.08)",
  lg: "0 18px 40px rgba(15, 23, 42, 0.12)",
  xl: "0 30px 70px rgba(15, 23, 42, 0.22)",
  brand: "0 12px 28px rgba(79, 70, 229, 0.35)",
} as const;

/** Spacing follows MUI's 8px unit (theme.spacing(1) = 8px). Section rhythm on marketing pages: 64px mobile, 96px desktop. */
export const space = { unit: 8, sectionMobile: 64, sectionDesktop: 96 } as const;

/** Motion: short and calm; every transition is switched off under prefers-reduced-motion. */
export const motion = { fast: "150ms", base: "200ms", slow: "400ms", easing: "cubic-bezier(0.2, 0, 0, 1)" } as const;

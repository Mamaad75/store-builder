"use client";

import { createTheme } from "@mui/material/styles";
import { color, font, radius, shadow, type } from "./tokens";

/**
 * The platform's MUI theme, built only from the design tokens (./tokens.ts, docs/design-system.md). Storefront themes do not use it.
 */

/** Keyboard focus must be clearly visible (WCAG 2.4.7; M3 audit): a solid 3px indigo outline on every button-like control and link. */
export const FOCUS_RING = `3px solid ${color.focus}`;

const MOBILE = "@media (max-width:600px)";

function heading(t: { size: number; mobile: number; lineHeight: number; weight: number }, display = true) {
  return {
    fontFamily: display ? font.display : font.body,
    fontSize: t.size / 16 + "rem",
    lineHeight: t.lineHeight,
    fontWeight: t.weight,
    letterSpacing: 0,
    [MOBILE]: { fontSize: t.mobile / 16 + "rem" },
  };
}

export const theme = createTheme({
  direction: "rtl",
  cssVariables: true,
  palette: {
    primary: { main: color.primary, dark: color.primaryHover, light: color.primarySoft, contrastText: color.onPrimary },
    secondary: { main: color.secondary, dark: color.secondaryHover, light: color.secondarySoft, contrastText: color.onSecondary },
    success: { main: color.success, light: color.successSoft },
    warning: { main: color.warning, light: color.warningSoft },
    error: { main: color.error, light: color.errorSoft },
    info: { main: color.info, light: color.infoSoft },
    text: { primary: color.text, secondary: color.textSecondary, disabled: color.textDisabled },
    background: { default: color.background, paper: color.surface },
    divider: color.border,
  },
  shape: { borderRadius: radius.md },
  typography: {
    fontFamily: font.body,
    h1: heading(type.h1),
    h2: heading(type.h2),
    h3: heading(type.h3),
    h4: heading(type.h4),
    h5: heading(type.h5, false),
    h6: heading(type.h6, false),
    body1: { fontSize: type.body1.size / 16 + "rem", lineHeight: type.body1.lineHeight },
    body2: { fontSize: type.body2.size / 16 + "rem", lineHeight: type.body2.lineHeight },
    caption: { fontSize: type.caption.size / 16 + "rem", lineHeight: type.caption.lineHeight },
    button: { textTransform: "none", fontWeight: type.button.weight, fontSize: type.button.size / 16 + "rem" },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: radius.sm + 2, paddingInline: 18 },
        sizeLarge: { paddingBlock: 10, paddingInline: 24, fontSize: "1rem" },
        outlined: { backgroundColor: color.surface },
      },
    },
    // Focus ring on every button, icon button, link-button, tab and accordion header.
    MuiButtonBase: {
      styleOverrides: {
        root: { "&.Mui-focusVisible": { outline: FOCUS_RING, outlineOffset: "2px" } },
      },
    },
    MuiLink: {
      defaultProps: { underline: "hover" },
      styleOverrides: {
        root: { fontWeight: 600, "&:focus-visible": { outline: FOCUS_RING, outlineOffset: "2px", borderRadius: "2px" } },
      },
    },
    MuiPaper: {
      styleOverrides: {
        outlined: { borderColor: color.border },
        rounded: { borderRadius: radius.lg },
      },
    },
    MuiCard: { defaultProps: { variant: "outlined" } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: radius.sm + 2,
          backgroundColor: color.surface,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: color.borderStrong },
          "&:hover:not(.Mui-focused):not(.Mui-error) .MuiOutlinedInput-notchedOutline": { borderColor: color.textMuted },
        },
      },
    },
    MuiAlert: {
      styleOverrides: { root: { borderRadius: radius.md, alignItems: "center" } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: radius.sm, fontWeight: 600 } },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: color.surfaceInverse, fontSize: "0.8125rem", borderRadius: radius.sm } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: radius.lg, boxShadow: shadow.xl } },
    },
  },
});

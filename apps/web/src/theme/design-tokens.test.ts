import { describe, expect, it } from "vitest";
import { contrastRatio } from "@store-builder/shared/templates/engine/color";
import { color, palette, sidebar } from "./tokens";

/** The design system's promise (docs/design-system.md): every text colour reaches WCAG 2.2 AA on the surfaces it is used on. */
describe("design tokens", () => {
  const surfaces = { surface: color.surface, background: color.background };

  it.each([
    ["text", color.text],
    ["textSecondary", color.textSecondary],
    ["primary (links, text buttons)", color.primary],
    ["primaryHover", color.primaryHover],
    ["secondary", color.secondary],
    ["success", color.success],
    ["warning", color.warning],
    ["error", color.error],
    ["info", color.info],
    ["onAccentSoft", color.onAccentSoft],
  ])("%s reaches 4.5:1 on white and on the page background", (_name, fg) => {
    for (const bg of Object.values(surfaces)) expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("textMuted reaches 4.5:1 on white (used for secondary captions on cards)", () => {
    expect(contrastRatio(color.textMuted, color.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["onPrimary on primary", color.onPrimary, color.primary],
    ["onPrimary on primaryHover", color.onPrimary, color.primaryHover],
    ["onSecondary on secondary", color.onSecondary, color.secondary],
    ["onAccentSoft on accentSoft", color.onAccentSoft, color.accentSoft],
    ["primary on primarySoft (badges)", color.primary, color.primarySoft],
    ["success on successSoft", color.success, color.successSoft],
    ["error on errorSoft", color.error, color.errorSoft],
    ["textInverse on surfaceInverse", color.textInverse, color.surfaceInverse],
    ["textInverseMuted on surfaceInverse", color.textInverseMuted, color.surfaceInverse],
    ["white on the brand gradient's violet end", "#ffffff", palette.violet[600]],
  ])("%s reaches 4.5:1", (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("the focus ring reaches 3:1 (non-text contrast) on white and the page background", () => {
    expect(contrastRatio(color.focus, color.surface)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color.focus, color.background)).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ["sidebar text", sidebar.text],
    ["sidebar muted text", sidebar.textMuted],
    ["sidebar group label", sidebar.groupLabel],
  ])("%s reaches 4.5:1 on the dark sidebar", (_name, fg) => {
    for (const bg of [sidebar.bg, sidebar.bgTop]) expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("the active item's white icon reaches 3:1 on its tile, and the sidebar focus ring 3:1 on the sidebar", () => {
    expect(contrastRatio("#ffffff", sidebar.iconTileActive)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(sidebar.focus, sidebar.bg)).toBeGreaterThanOrEqual(3);
  });
});

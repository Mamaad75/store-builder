"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { color, palette, radius, shadow } from "@/theme/tokens";

export interface AppTabItem<V extends string = string> {
  value: V;
  label: string;
  /** A small number after the label (e.g. how many items). */
  count?: number;
  /** Anything else after the label (e.g. a status chip). */
  badge?: ReactNode;
}

/**
 * The platform's tabs: a soft segmented track where the selected tab is a raised white pill. Scrolls sideways when the tabs do not fit
 * (phones), keeps MUI's keyboard model (arrow keys move between tabs) and the tab / tablist roles.
 */
export default function AppTabs<V extends string>({
  value,
  onChange,
  items,
  ariaLabel,
  fullWidth = false,
}: {
  value: V;
  onChange: (value: V) => void;
  items: AppTabItem<V>[];
  ariaLabel: string;
  /** Stretch the track to the container's width (tabs share it equally). */
  fullWidth?: boolean;
}) {
  return (
    <Box sx={{ display: fullWidth ? "block" : "flex", maxWidth: "100%" }}>
      <Tabs
        value={value}
        onChange={(_, v: V) => onChange(v)}
        aria-label={ariaLabel}
        variant={fullWidth ? "fullWidth" : "scrollable"}
        scrollButtons={false}
        sx={{
          minHeight: 0,
          p: 0.5,
          borderRadius: `${radius.md}px`,
          bgcolor: palette.slate[100],
          border: `1px solid ${color.border}`,
          maxWidth: "100%",
          "& .MuiTabs-flexContainer": { gap: 0.5 },
          "& .MuiTabs-indicator": {
            height: "100%",
            borderRadius: `${radius.sm + 1}px`,
            bgcolor: color.surface,
            boxShadow: shadow.sm,
            zIndex: 0,
          },
          "@media (prefers-reduced-motion: reduce)": { "& .MuiTabs-indicator": { transition: "none" } },
        }}
      >
        {items.map((t) => (
          <Tab
            key={t.value}
            value={t.value}
            disableRipple
            label={
              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                {t.label}
                {t.count !== undefined && (
                  <Box
                    component="span"
                    className="app-tab-count"
                    sx={{ minWidth: 22, px: 0.75, py: 0.1, borderRadius: `${radius.pill}px`, fontSize: 12, fontWeight: 700, lineHeight: 1.7, textAlign: "center" }}
                  >
                    {t.count.toLocaleString("fa-IR")}
                  </Box>
                )}
                {t.badge}
              </Box>
            }
            sx={{
              zIndex: 1,
              minHeight: 38,
              minWidth: 0,
              px: 2,
              py: 0.75,
              borderRadius: `${radius.sm + 1}px`,
              fontSize: 14.5,
              fontWeight: 600,
              color: color.textSecondary,
              whiteSpace: "nowrap",
              transition: "color 150ms ease",
              "&:hover": { color: color.text },
              "&.Mui-selected": { color: color.primary },
              "& .app-tab-count": { bgcolor: palette.slate[200], color: color.textSecondary },
              "&.Mui-selected .app-tab-count": { bgcolor: color.primarySoft, color: color.primary },
              "&.Mui-focusVisible": { outline: `3px solid ${color.focus}`, outlineOffset: "-3px" },
            }}
          />
        ))}
      </Tabs>
    </Box>
  );
}

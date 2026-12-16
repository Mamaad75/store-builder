"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import AppTabs from "@/components/ui/AppTabs";
import DealsPanel from "./DealsPanel";
import WheelPanel from "./WheelPanel";

type Tab = "deals" | "wheel";

/** Seasonal campaigns: flash deals and the prize wheel, one tab each (the tab is kept in the address for sharing and going back). */
export default function CampaignsManager({ storeId, initialTab }: { storeId: string; initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
      <AppTabs
        ariaLabel="نوع کمپین"
        value={tab}
        onChange={(v) => {
          setTab(v);
          window.history.replaceState(null, "", v === "wheel" ? "?tab=wheel" : window.location.pathname);
        }}
        items={[
          { value: "deals" as const, label: "پیشنهاد شگفت‌انگیز" },
          { value: "wheel" as const, label: "گردونهٔ شانس" },
        ]}
      />
      {tab === "deals" ? <DealsPanel storeId={storeId} /> : <WheelPanel storeId={storeId} />}
    </Box>
  );
}

import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CampaignsManager from "@/components/campaigns/CampaignsManager";
import { requireUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "کمپین‌ها و گردونه" };

export default async function CampaignsPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const { storeId } = await params;
  const q = await searchParams;
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1.5 }}>
        کمپین‌ها و گردونه
      </Typography>
      <CampaignsManager storeId={storeId} initialTab={q.tab === "wheel" ? "wheel" : "deals"} />
    </Box>
  );
}

import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ChannelsManager from "@/components/channels/ChannelsManager";
import { requireUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "کانال‌های فروش" };

export default async function ChannelsPage({ params }: { params: Promise<{ storeId: string }> }) {
  await requireUser();
  const { storeId } = await params;
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>کانال‌های فروش</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        محصولات فروشگاهتان را در سایت‌های مقایسه قیمت و بازارها نمایش دهید. تا وقتی کانالی را وصل نکنید، هیچ اطلاعاتی برای آن فرستاده نمی‌شود.
      </Typography>
      <ChannelsManager storeId={storeId} />
    </Box>
  );
}

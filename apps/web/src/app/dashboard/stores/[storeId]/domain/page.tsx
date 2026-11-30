import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CustomDomainManager from "@/components/publish/CustomDomainManager";
import { requireUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "دامنه‌ی اختصاصی" };

export default async function DomainPage({ params }: { params: Promise<{ storeId: string }> }) {
  await requireUser();
  const { storeId } = await params;
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
        دامنه‌ی اختصاصی
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        فروشگاه را به دامنه‌ی خودتان وصل کنید؛ برای اینماد و درگاه پرداخت لازم است.
      </Typography>
      <CustomDomainManager storeId={storeId} />
    </Box>
  );
}

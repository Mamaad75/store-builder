import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { TextLink } from "@/components/NextLinks";
import ProductImport from "@/components/catalog/ProductImport";
import { requireUser } from "@/modules/auth/session";
import { getStore } from "@/gateway/stores";
import { NotFoundError } from "@store-builder/shared/modules/stores/errors";

export const metadata: Metadata = { title: "ورود محصولات از اکسل" };

export default async function ImportProductsPage({ params }: { params: Promise<{ storeId: string }> }) {
  await requireUser();
  const { storeId } = await params;
  try {
    await getStore(storeId);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 4 } }}>
      <TextLink href={`/dashboard/stores/${storeId}/products`} underline="hover" sx={{ display: "inline-block", mb: 1.5 }}>
        → بازگشت به محصولات
      </TextLink>
      <Typography variant="h6" component="h2" gutterBottom sx={{ fontWeight: 700 }}>
        ورود محصولات از اکسل
      </Typography>
      <ProductImport storeId={storeId} />
    </Paper>
  );
}

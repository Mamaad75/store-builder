import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { TextLink } from "@/components/NextLinks";
import { BRAND, BrandLogo } from "@/components/brand/BrandLogo";
import EnamadSeal from "@/templates/common/EnamadSeal";

/** The platform's own eNamad trust seal (onyshop.ir, owner request 2026-12-22). Public by design: eNamad publishes it on the seal page. */
const PLATFORM_ENAMAD = { id: "9409566", code: "ahELtWQ23erIc85cvc8n07BxzA4kggn4" };

export default function SiteFooter() {
  return (
    <Box component="footer" data-print="hide" sx={{ borderTop: 1, borderColor: "divider", py: 3, mt: 6 }}>
      <Container>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <BrandLogo size={28} />
            <Typography variant="body2" color="text.secondary">{BRAND.slogan}</Typography>
          </Stack>
          <Stack component="nav" aria-label="پیوندهای پایین صفحه" direction="row" spacing={2}>
            <TextLink href="/terms">شرایط استفاده</TextLink>
            <TextLink href="/privacy">حریم خصوصی</TextLink>
          </Stack>
          <EnamadSeal enamad={PLATFORM_ENAMAD} />
        </Stack>
      </Container>
    </Box>
  );
}

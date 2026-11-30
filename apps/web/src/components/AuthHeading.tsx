import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { color } from "@/theme/tokens";

/** Title and one-line explanation at the top of the sign-in, sign-up and recovery forms. */
export default function AuthHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Box sx={{ mb: 3.5 }}>
      <Typography variant="h1" sx={{ fontSize: { xs: 26, md: 30 }, mb: 1 }}>
        {title}
      </Typography>
      <Typography sx={{ color: color.textSecondary }}>{subtitle}</Typography>
    </Box>
  );
}

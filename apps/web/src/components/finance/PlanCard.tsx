import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { PLAN_FEATURES, monthlyEquivalent, periodLabel, type PlanFeature } from "@store-builder/shared/modules/billing/billing";
import { color, gradient, radius, shadow } from "@/theme/tokens";

const fa = (n: number) => n.toLocaleString("fa-IR");
const tomanText = (n: number) => `${fa(n)} تومان`;

/** What a plan card shows: one period of a tier (the super admin's preview uses the same card as the store's billing page). */
export interface PlanCardPlan {
  name: string;
  tagline: string;
  description: string;
  priceToman: number;
  compareAtToman: number | null;
  durationDays: number;
  maxProducts: number;
  maxStaff: number;
  features: readonly PlanFeature[];
  highlight: boolean;
}

/**
 * One plan as a card: name and tagline, the price for the period (and a real former price struck through), the monthly equivalent,
 * what it saves against the tier's shortest period, its limits and listed features, and the action.
 */
export default function PlanCard({ plan, savingPercent = 0, current = false, action, testId = "plan-card", as = "li", includes }: {
  plan: PlanCardPlan;
  /** A cheaper tier whose features this one has too: the card says «همهٔ امکانات X، به‌علاوه:» and lists only the rest. */
  includes?: { name: string; features: readonly PlanFeature[] };
  /** Cheaper per month than the tier's shortest period, in percent (0 = do not show). */
  savingPercent?: number;
  /** The store's running plan. */
  current?: boolean;
  action?: ReactNode;
  testId?: string;
  as?: "li" | "div";
}) {
  const off = plan.compareAtToman ? Math.round((1 - plan.priceToman / plan.compareAtToman) * 100) : 0;
  const free = plan.priceToman === 0;
  return (
    <Box
      component={as}
      data-testid={testId}
      data-highlight={plan.highlight || undefined}
      sx={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        p: { xs: 2.25, md: 2.75 },
        pt: plan.highlight ? { xs: 4, md: 4.5 } : undefined,
        borderRadius: `${radius.lg}px`,
        bgcolor: color.surface,
        border: `1px solid ${plan.highlight ? color.primary : color.border}`,
        boxShadow: plan.highlight ? shadow.lg : shadow.sm,
        outline: plan.highlight ? `3px solid ${color.primarySoft}` : undefined,
        minWidth: 0,
      }}
    >
      {plan.highlight && (
        <Box
          aria-hidden={false}
          sx={{ position: "absolute", insetInline: 0, top: 0, py: 0.6, textAlign: "center", borderRadius: `${radius.lg}px ${radius.lg}px 0 0`, background: gradient.brand, color: color.onPrimary, fontSize: 13, fontWeight: 700 }}
        >
          محبوب‌ترین انتخاب
        </Box>
      )}
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 0.5 }}>
        <Typography component="h4" sx={{ fontSize: 20, fontWeight: 800, color: color.text }}>{plan.name}</Typography>
        <Stack direction="row" spacing={0.75}>
          {current && <Chip size="small" color="success" label="پلن فعلی" />}
          {off > 0 && <Chip size="small" label={`${fa(off)}٪ تخفیف`} sx={{ bgcolor: color.accentSoft, color: color.onAccentSoft, fontWeight: 700 }} />}
        </Stack>
      </Stack>
      {plan.tagline && <Typography variant="body2" sx={{ color: color.textSecondary, mt: -0.75 }}>{plan.tagline}</Typography>}

      <Box>
        {plan.compareAtToman && <Typography component="s" variant="body2" sx={{ color: color.textMuted, display: "block" }}>{tomanText(plan.compareAtToman)}</Typography>}
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "baseline", flexWrap: "wrap" }}>
          <Typography component="p" sx={{ fontSize: { xs: 26, md: 30 }, fontWeight: 900, color: color.text, lineHeight: 1.3 }}>{free ? "رایگان" : tomanText(plan.priceToman)}</Typography>
          <Typography variant="body2" sx={{ color: color.textSecondary }}>/ {periodLabel(plan.durationDays)}</Typography>
        </Stack>
        {!free && plan.durationDays > 31 && (
          <Typography variant="body2" sx={{ color: color.textSecondary }}>
            ماهانه حدود {tomanText(monthlyEquivalent(plan.priceToman, plan.durationDays))}
            {savingPercent > 0 && <Box component="span" sx={{ color: color.success, fontWeight: 700 }}> · {fa(savingPercent)}٪ صرفه‌جویی</Box>}
          </Typography>
        )}
      </Box>

      {action}

      <Box sx={{ borderTop: `1px dashed ${color.borderStrong}`, pt: 1.5 }}>
        <Box component="ul" aria-label={`امکانات پلن ${plan.name}`} sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.9 }}>
          <Feature>تا <strong>{fa(plan.maxProducts)}</strong> محصول</Feature>
          <Feature>{plan.maxStaff === 0 ? "فقط مالک فروشگاه" : <>{fa(plan.maxStaff)} همکار در پنل</>}</Feature>
          {includes && <Box component="li" sx={{ fontSize: 14, fontWeight: 700, color: color.text, pt: 0.5 }}>همهٔ امکانات «{includes.name}»، به‌علاوه:</Box>}
          {plan.features.filter((f) => !includes?.features.includes(f)).map((f) => <Feature key={f}>{PLAN_FEATURES[f]}</Feature>)}
        </Box>
        {plan.description && <Typography variant="body2" sx={{ color: color.textSecondary, mt: 1.25, overflowWrap: "anywhere" }}>{plan.description}</Typography>}
      </Box>
    </Box>
  );
}

function Feature({ children }: { children: ReactNode }) {
  return (
    <Box component="li" sx={{ display: "flex", gap: 1, alignItems: "flex-start", fontSize: 14, color: color.text }}>
      <Box component="span" aria-hidden sx={{ flex: "none", mt: "2px", width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: color.secondarySoft, color: color.secondary }}>
        <CheckRoundedIcon sx={{ fontSize: 15 }} />
      </Box>
      <span>{children}</span>
    </Box>
  );
}

import { WHEEL_COLORS, campaignState, type CampaignState, type PublicWheel } from "@store-builder/shared/modules/campaigns/campaigns";

/** A campaign with its state at `now` (scheduled / running / ended / off). */
export const withState = <C extends { active: boolean; startsAt: string; endsAt: string }>(c: C, now: Date): C & { state: CampaignState } => ({ ...c, state: campaignState(c, now) });

/** The wheel as a shopper sees it: labels and colours only; the chances (weights) and prize values never leave the API. */
export function publicSlices(w: { segments: readonly { label: string }[] }): PublicWheel["segments"] {
  return w.segments.map((s, i) => ({ label: s.label, color: WHEEL_COLORS[i % WHEEL_COLORS.length]! }));
}

/** Field errors keyed by the issue path ("items.0.percent"), as the dashboard forms show them. */
export function fieldErrorsOf(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const i of issues) (out[i.path.map(String).join(".") || "_"] ??= []).push(i.message);
  return out;
}

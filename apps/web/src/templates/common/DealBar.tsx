import { OCCASION_INFO, headlineDeal } from "@store-builder/shared/modules/campaigns/campaigns";
import type { RenderContext } from "../types";
import Countdown from "./Countdown";

/**
 * The running flash deal above the page, in the occasion's colours (Yalda red, Black Friday black and gold, Nowruz green): its title, the
 * biggest discount, a live countdown to its end and a link to the store's deals page. Nothing when no deal runs.
 */
export default function DealBar({ ctx }: { ctx: Pick<RenderContext, "data" | "href"> }) {
  const d = headlineDeal(ctx.data);
  if (!d) return null;
  const o = OCCASION_INFO[d.occasion];
  return (
    <div role="region" aria-label="پیشنهاد شگفت‌انگیز" data-deal-bar="" dir="rtl" style={{ background: o.bg, color: o.fg, padding: "8px 16px", fontSize: 14, lineHeight: 1.6, fontFamily: '"Vazirmatn Variable", Vazirmatn, Tahoma, sans-serif' }}>
      <a href={ctx.href("/deals")} style={{ color: "inherit", textDecoration: "none", display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center", justifyContent: "center", minHeight: 28 }}>
        <strong style={{ color: o.accent }}>{d.title}</strong>
        <span>تا {d.maxPercent.toLocaleString("fa-IR")}٪ تخفیف روی {d.count.toLocaleString("fa-IR")} محصول</span>
        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          <span aria-hidden>⏱</span>
          <Countdown endsAt={d.endsAt} />
        </span>
        <span style={{ textDecoration: "underline" }}>مشاهده</span>
      </a>
    </div>
  );
}

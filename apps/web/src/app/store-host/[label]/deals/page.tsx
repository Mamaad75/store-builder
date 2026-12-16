import type { Metadata } from "next";
import { variantKey, variantWidthsFor } from "@store-builder/shared/lib/storage/variants";
import { OCCASION_INFO, headlineDeal } from "@store-builder/shared/modules/campaigns/campaigns";
import { productPriceLabel } from "@store-builder/shared/templates/storefront-data";
import { productHref } from "@/templates/kit/primitives";
import Countdown from "@/templates/common/Countdown";
import { ProductDiscount } from "@/templates/common/Discount";
import { ShopPage } from "../_shop";
import s from "@/components/shop/campaigns.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پیشنهاد شگفت‌انگیز" };

/**
 * The store's running flash deals: every discounted product with its own countdown, the deepest discount first. The prices are the
 * request's own (the published data with linked prices and running deals), the same the cart and checkout charge.
 */
export default function DealsPage({ params }: { params: Promise<{ label: string }> }) {
  return (
    <ShopPage params={params}>
      {(ctx) => {
        if (!ctx) return null;
        const head = headlineDeal(ctx.data);
        const deals = ctx.data.products.filter((p) => p.deal).sort((a, b) => b.deal!.percent - a.deal!.percent || a.deal!.endsAt.localeCompare(b.deal!.endsAt));
        const o = OCCASION_INFO[head?.occasion ?? "GENERAL"];
        return (
          <section className={s.deals} aria-labelledby="deals-title">
            <header className={s.dealsHero} style={{ background: o.bg, color: o.fg }}>
              <p className={s.dealsKicker} style={{ color: o.accent }}>
                {head ? o.label : "پیشنهاد شگفت‌انگیز"}
              </p>
              <h1 id="deals-title" className={s.dealsTitle}>
                {head?.title ?? "پیشنهاد شگفت‌انگیز"}
              </h1>
              {head && (
                <p className={s.dealsSub}>
                  تا <strong>{head.maxPercent.toLocaleString("fa-IR")}٪</strong> تخفیف، فقط تا <Countdown endsAt={head.endsAt} className={s.clock} />
                </p>
              )}
            </header>
            {deals.length === 0 ? (
              <p className={s.empty}>الان پیشنهاد شگفت‌انگیزی فعال نیست؛ به‌زودی برمی‌گردیم.</p>
            ) : (
              <ul className={s.dealGrid}>
                {deals.map((p) => {
                  const img = p.image;
                  const width = img?.variants && variantWidthsFor(img.width)[0];
                  const src = img ? ctx.mediaUrl(width ? variantKey(img.key, width) : img.key) : null;
                  return (
                    <li key={p.id} className={s.dealCard} data-testid="deal-card">
                      <a href={productHref(ctx, p)} className={s.dealLink}>
                        <span className={s.dealBadge}>{p.deal!.percent.toLocaleString("fa-IR")}٪</span>
                        <span className={s.dealImage}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {src ? <img src={src} alt="" loading="lazy" /> : <span aria-hidden>🛍</span>}
                        </span>
                        <span className={s.dealName}>{p.name}</span>
                        <span className={s.dealPrice}>
                          {productPriceLabel(p)}
                          <ProductDiscount product={p} />
                        </span>
                        <span className={s.dealClock}>
                          <span aria-hidden>⏱ </span>
                          <Countdown endsAt={p.deal!.endsAt} />
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      }}
    </ShopPage>
  );
}

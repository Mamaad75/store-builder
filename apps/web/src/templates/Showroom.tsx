import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { listUrl } from "@store-builder/shared/templates/engine/listing";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import { productPriceLabel } from "@store-builder/shared/templates/storefront-data";
import { Art, productHref } from "./kit/primitives";
import { CONTACT_ICON, Icon } from "./kit/icons";
import type { RenderContext, SectionComponent } from "./types";
import s from "./showroom.module.css";

const collections: Record<string, string> = {
  bazaar: "گردش در بازار", circuit: "تجهیزات و دستگاه‌ها", sormeh: "ویترین زیبایی", dookht: "دفتر استایل",
  arcade: "انتخاب پلتفرم", sofreh: "انتخاب خوراکی", golkhaneh: "از دل گلخانه", khaneh: "برای هر اتاق",
};

function Routes({ ctx }: { ctx: RenderContext }) {
  return <nav className={s.routes} aria-label="راهنمای فروشگاه">
    {ctx.page.type !== "ABOUT" && ctx.data.pages.some(p => p.type === "ABOUT") && <a href={ctx.href("/about")}><Icon name="info" /> دربارهٔ ما</a>}
    {(ctx.info || ctx.page.type !== "CONTACT") && ctx.data.pages.some(p => p.type === "CONTACT") && <a href={ctx.href("/contact")}><Icon name="headset" /> تماس با ما</a>}
    {ctx.info?.key !== "faq" && ctx.data.store.infoPages?.faq?.trim() && <a href={ctx.href("/info/faq")}><Icon name="chat" /> پرسش‌های متداول</a>}
    <a href={ctx.href("/products")}><Icon name="bag" /> فروشگاه</a>
  </nav>;
}

export function Portrait({ ctx, title, body }: { ctx: RenderContext; title: string; body?: string }) {
  const product = ctx.data.products.find(p => p.image);
  const hero = ctx.data.pages.find(p => p.type === "HOME")?.sections.find(section => section.type === "hero");
  const imageId = typeof hero?.props.imageId === "string" ? hero.props.imageId : undefined;
  const faq = ctx.info?.key === "faq";
  return <header className={s.portrait}>
    <div><strong><Icon name={faq ? "chat" : ctx.page.type === "ABOUT" ? "info" : "headset"} />{ctx.data.store.name}</strong>
      <h1>{title}</h1>{body && <p>{body}</p>}
    </div>
    {(product || imageId) && <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>}
  </header>;
}

export const StoryPage: SectionComponent<"richText"> = ({ ctx, section }) => {
  const first = ctx.page.sections.find(item => item.type === "richText")?.id === section.id;
  if (!first) return <section className={s.prose}><h2>{section.props.title}</h2><p>{section.props.body}</p></section>;
  const photos = ctx.data.products.filter(p => p.image).slice(0, 3);
  return <div className={s.about}>
    <Portrait ctx={ctx} {...section.props} />
    {photos.length > 0 && <section className={s.album}>
      <h2>{collections[ctx.data.template.key]}</h2>
      <div>{photos.map((p, index) => <a key={p.id} href={productHref(ctx,p)}>
        <figure><Art ctx={ctx} product={p} /></figure>
        <span><small>{formatNumberFa(index+1)}</small>{p.name}<Icon name="chevron" /></span>
      </a>)}</div>
    </section>}
    <Routes ctx={ctx} />
  </div>;
};

export const SupportPage: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const links = buildContactLinks(ctx.data.store.contact,ctx.data.store.social);
  return <div className={s.contact}>
    <Portrait ctx={ctx} {...section.props} />
    {links.length > 0 && <address>{links.map(link => {
      const content = <><span><Icon name={CONTACT_ICON[link.kind]} size={24} /></span>
        <div><strong>{link.label}</strong><bdi>{link.value}</bdi></div></>;
      return link.href ? <a key={link.kind} href={link.href}>{content}<Icon name="chevron" /></a> : <div key={link.kind}>{content}</div>;
    })}</address>}
    <Routes ctx={ctx} />
  </div>;
};

export function HelpPage({ ctx, children }: { ctx: RenderContext; children: React.ReactNode }) {
  return <article className={s.help} data-info="faq">
    <Portrait ctx={ctx} title={ctx.info!.title} />
    <div className={s.answers}>{children}</div>
    <Routes ctx={ctx} />
  </article>;
}

export const VisualFilters: SectionComponent<"categoryFilter"> = ({ ctx }) => {
  if (!ctx.data.categories.length) return null;
  const { category, q, sort } = ctx.query;
  return <nav className={s.browse} aria-label="انتخاب تصویری دسته‌بندی">
    <a href={listUrl(ctx,{q,sort})} aria-current={!category ? "true" : undefined}><span><Icon name="grid" size={26} /></span>همه</a>
    {ctx.data.categories.map(cat => {
      const product = ctx.data.products.find(p => p.categoryId === cat.id && p.image);
      return <a key={cat.id} aria-current={category === cat.slug ? "true" : undefined} href={listUrl(ctx,{q,sort,category:cat.slug})}>
        <span>{product ? <Art ctx={ctx} product={product} /> : <Icon name="bag" />}</span>{cat.name}
      </a>;
    })}
  </nav>;
};

export function Collection({ ctx, related = false }: { ctx: RenderContext; related?: boolean }) {
  const current = related ? ctx.product : undefined;
  const pool = ctx.data.products.filter(p => p.image && p.stockQuantity > 0 && p.id !== current?.id);
  const items = current
    ? [...pool.filter(p => p.categoryId === current.categoryId), ...pool.filter(p => p.categoryId !== current.categoryId)].slice(0, 3)
    : pool.slice(-3);
  if (!items.length) return null;
  return <section className={s.collection} data-related={related} aria-label={related ? "پیشنهادهای دیگر" : "منتخب فروشگاه"}>
    <h2>{related ? "پیشنهادهای دیگر" : collections[ctx.data.template.key]}</h2>
    <div>{items.map(p =>
      <a key={p.id} href={productHref(ctx,p)}>
        <span><Art ctx={ctx} product={p} /></span>
        <div>
          {p.specs?.[0] && <small>{p.specs[0].label} · {p.specs[0].value}</small>}
          <strong>{p.name}</strong>
          <b>{productPriceLabel(p)} <Icon name="chevron" size={16} /></b>
        </div>
      </a>
    )}</div>
  </section>;
}

export function Compare({ ctx }: { ctx: RenderContext }) {
  const item = ctx.product;
  if (!item) return null;
  const others = ctx.data.products.filter(p => p.id !== item.id && p.categoryId === item.categoryId).slice(0, 3);
  const choices = others.length ? others : ctx.data.products.filter(p => p.id !== item.id).slice(0, 3);
  if (!choices.length) return null;
  return <>
  <section className={s.compare} aria-label="مقایسه محصولات">
    <details>
      <summary>
        <span className={s.samples} aria-hidden="true">
          {choices.filter(p => p.image).map(p => <span key={p.id}><Art ctx={ctx} product={p} /></span>)}
        </span>
        مقایسه با {others.length ? "کالاهای این دسته" : "سایر محصولات"}
        <Icon name="chevron" />
      </summary>
      <div className={s.options}>
        {[item,...choices].map((p, i) => <article key={p.id}>
          <a href={productHref(ctx,p)} aria-current={i === 0 ? "page" : undefined}>
            <figure><Art ctx={ctx} product={p} /></figure><strong>{p.name}</strong>
          </a>
          <b>{productPriceLabel(p)}</b>
          <span>{p.stockQuantity > 0 ? "موجود" : "ناموجود"}</span>
          {p.specs?.slice(0,4).map((spec,index) => <p key={index}>{spec.label}<strong>{spec.value}</strong></p>)}
        </article>)}
      </div>
    </details>
  </section>
  <Collection ctx={ctx} related />
  </>;
}

import type { ReactNode } from "react";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { categoryOf, featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { sormehKohlTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { ActionArt } from "../kit/ActionArt";
import { Icon } from "../kit/icons";
import { Art, Brand, Contacts, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, Skip, Sort, Specs, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./kohl.module.css";

/**
 * Sormeh v5 (2026-12): a quiet beauty counter with its own skeleton (no shared v4 landing layer). Everything hangs on one centre line:
 * the logo, the navigation, borderless products three at a time, and a product page in a single column. The one bold element is the
 * stroke of kohl (sormeh means kohl) drawn over the hero's arch; its tapered line returns only as the mark of the current link.
 */

type Block = Parameters<ExtraSectionComponent>[0];

const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;
const inStock = (p: StorefrontProduct) => p.stockQuantity > 0;
const pairs = (value: unknown, max: number) => String(value ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, max);

/* ---------- pieces ---------- */

function Cost({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  if (!inStock(product)) return <p className={s.cost}><span>ناموجود</span></p>;
  return (
    <p className={s.cost}>
      <strong>{productPriceLabel(product)}</strong>
      {off && (
        <span data-testid="price-discount">
          <span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del> <span>{formatNumberFa(off.percent)}٪<span className={s.sr}> تخفیف</span></span>
        </span>
      )}
      {product.deal && <span className={s.deal} title={product.deal.title}>شگفت‌انگیز</span>}
    </p>
  );
}

/** The theme's product card: a tall photo without any box, then name and price on the centre line. */
function Portrait({ ctx, product, heading: Title = "h3", line = true }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3"; line?: boolean }) {
  return (
    <article className={s.portrait} data-available={inStock(product)}>
      <figure><Art ctx={ctx} product={product} /></figure>
      <Title><a href={productHref(ctx, product)}>{product.name}</a></Title>
      {line && product.description && <p>{product.description}</p>}
      <Cost product={product} />
    </article>
  );
}

function Trio({ ctx, items, heading }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3" }) {
  return <ul className={s.trio} data-structure="borderless-trio">{items.map((p) => <li key={p.id}><Portrait ctx={ctx} product={p} heading={heading} /></li>)}</ul>;
}

function Head({ id, title, body }: { id: string; title: string; body?: string }) {
  return <div className={s.head}><h2 id={id}>{title}</h2>{body && <p>{body}</p>}</div>;
}

const More = ({ href, children }: { href: string; children: ReactNode }) => <p className={s.more}><a className={s.ghost} href={href}>{children}</a></p>;

/** Categories as large words on one line: what the visitor needs, not another row of pictures. */
function Words({ ctx, limit }: { ctx: RenderContext; limit: number }) {
  return <ul className={s.words}>{ctx.data.categories.slice(0, limit).map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}</a></li>)}</ul>;
}

/* ---------- chrome ---------- */

function SearchForm({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="نام محصول، رنگ یا رایحه" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button aria-label="جستجو"><Icon name="search" size={20} /></button>
    </form>
  );
}

/** Where a store really announces new products. There is no mailing list on the platform, so the e-mail button writes to the shop. */
function Follow({ ctx }: { ctx: RenderContext }) {
  const links = buildContactLinks(ctx.data.store.contact, ctx.data.store.social).filter((link) => ["instagram", "telegram", "email"].includes(link.kind) && link.href);
  if (!links.length) return null;
  return (
    <section className={s.follow} aria-labelledby="follow-heading">
      <h2 id="follow-heading">از تازه‌ها باخبر شوید</h2>
      <ul>{links.map((link) => (
        <li key={link.kind}>
          <a className={s.ghost} href={link.kind === "email" ? `${link.href}?subject=${encodeURIComponent("خبر محصولات تازه را برایم بفرستید")}` : link.href}>
            {link.kind === "email" ? "درخواست با ایمیل" : link.label}
          </a>
        </li>
      ))}</ul>
    </section>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store, categories } = ctx.data;
  const pages = navItems(ctx);
  const plain = pages.filter((p) => p.type !== "PRODUCTS" && p.type !== "HOME");
  const listing = ctx.page.type === "PRODUCTS";
  const here = (slug?: string) => listing && ctx.query.category === slug ? "page" as const : undefined;
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="sormeh-kohl">
      <Skip />
      <DropdownCloser />
      <header className={s.header} data-structure="centred-masthead">
        <div className={s.masthead}>
          <div className={s.side}>
            <details className={s.burger} data-dropdown="">
              <summary aria-label="منو"><Icon name="menu" size={22} /></summary>
              <nav className={s.sheet} aria-label="منوی فروشگاه">
                <ul>
                  <li><a href={ctx.href("/products")} aria-current={here()}>همهٔ محصولات</a></li>
                  {categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={here(c.slug)}>{c.name}</a></li>)}
                </ul>
                <ul>{pages.filter((p) => p.type !== "PRODUCTS").map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>
              </nav>
            </details>
            <details data-dropdown="">
              <summary aria-label="باز کردن جستجو"><Icon name="search" size={21} /></summary>
              <div className={s.sheet}><SearchForm ctx={ctx} /></div>
            </details>
          </div>
          <Brand ctx={ctx} />
          <div className={s.side}><ShopNav ctx={ctx} /></div>
        </div>
        <nav className={s.links} aria-label="منوی اصلی">
          <a href={ctx.href("/products")} aria-current={here()}>همهٔ محصولات</a>
          {categories.slice(0, 5).map((c) => <a key={c.id} href={listUrl(ctx, { category: c.slug })} aria-current={here(c.slug)}>{c.name}</a>)}
          {plain.map((p) => <a key={p.type} href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a>)}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={s.main}>
        <MissingHeading ctx={ctx} />
        {listing && <ListTitle ctx={ctx} />}
        {children}
      </main>
      <footer className={s.footer} data-structure="light-centred-footer">
        <Follow ctx={ctx} />
        <Brand ctx={ctx} />
        {store.description && <p>{store.description}</p>}
        <nav aria-label="پیوندهای پایانی"><ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)}>{p.title}</a></li>)}</ul></nav>
        <Contacts ctx={ctx} />
        <EnamadSeal enamad={store.enamad} />
      </footer>
    </div>
  );
}

/* ---------- home ---------- */

/** One stroke of kohl over the arch: thin at both ends, heavy at the crown, with the small wing of an eyeliner. Pure decoration. */
const Kohl = () => (
  <svg className={s.kohl} viewBox="0 0 440 540" aria-hidden="true">
    <path d="M458 404C466 352 472 300 472 224C472 82 359 -36 220 -36C81 -36 -32 80 -32 220C-32 302 -52 368 -106 404C-44 382 -14 312 -14 222C-14 92 91 -12 220 -12C349 -12 456 92 456 222C456 292 458 350 458 404Z" />
  </svg>
);

const Hero: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  return (
    <section className={s.hero} data-structure="half-arch-hero" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {buttonText && <a className={s.pill} href={ctx.href(buttonLink)}>{buttonText}</a>}
      </div>
      <div className={s.niche}><div><figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure><Kohl /></div></div>
    </section>
  );
};

const Needs: ExtraSectionComponent = ({ section, ctx }) => {
  if (!ctx.data.categories.length) return null;
  const title = String(section.props.title);
  return (
    <section className={s.needs} data-structure="category-words" aria-label={title || "دسته‌ها"}>
      {title && <h2>{title}</h2>}
      <Words ctx={ctx} limit={Number(section.props.limit) || 8} />
    </section>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={section.props.title} />
      <Trio ctx={ctx} items={items} />
      <More href={ctx.href("/products")}>دیدن همهٔ محصولات</More>
    </section>
  );
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="hanging-arch" aria-labelledby={`${section.id}-heading`}>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.pill} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
      </div>
    </section>
  );
};

/** One product held up close, its details on both sides of the photo. It prefers a product the featured trio does not already show. */
const CloseUp: ExtraSectionComponent = ({ section, ctx }) => {
  const trio = ctx.page.sections.find((item) => item.type === "featuredProducts");
  const shown = new Set(trio?.type === "featuredProducts" ? featuredProducts(ctx, trio.props.limit).map((p) => p.id) : []);
  const ready = ctx.data.products.filter((p) => inStock(p) && p.image);
  const items = [...ready.filter((p) => !shown.has(p.id)), ...ready.filter((p) => shown.has(p.id))].slice(0, Number(section.props.limit) || 3);
  const [p, ...others] = items;
  if (!p) return null;
  const specs = p.specs.slice(0, 4);
  const half = Math.ceil(specs.length / 2);
  const side = (rows: typeof specs) => rows.length > 0 && <dl>{rows.map((spec, i) => <div key={i}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>)}</dl>;
  return (
    <section data-structure="close-up" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} body={String(section.props.body || "")} />
      <div className={s.closeUp}>
        {side(specs.slice(0, half))}
        <figure><Art ctx={ctx} product={p} /></figure>
        {side(specs.slice(half))}
      </div>
      <div className={s.closeText}>
        <h3>{p.name}</h3>
        {p.description && <p>{p.description}</p>}
        <a className={s.pill} href={productHref(ctx, p)} aria-label={`دیدن ${p.name}، ${productPriceLabel(p)}`}>{productPriceLabel(p)}</a>
        {others.length > 0 && <p>همچنین ببینید: {others.map((o, i) => <span key={o.id}>{i > 0 && "، "}<a href={productHref(ctx, o)}>{o.name}</a></span>)}</p>}
      </div>
    </section>
  );
};

function shelfItems({ section, ctx }: Block) {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return { category, items: [] };
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || inStock(p)));
  return { category, items: items.slice(0, Number(section.props.limit) || 6) };
}

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const { items } = shelfItems({ section, ctx });
  if (!items.length) return null;
  return (
    <section className={s.shelf} data-structure="quiet-shelf" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} />
      <div tabIndex={0} role="group" aria-labelledby={`${section.id}-heading`}>
        <ul>{items.map((p) => <li key={p.id}><Portrait ctx={ctx} product={p} line={false} /></li>)}</ul>
      </div>
    </section>
  );
};

const Guide: ExtraSectionComponent = ({ section }) => {
  const items = pairs(section.props.items, 6).filter(([, body]) => body);
  if (!items.length) return null;
  return (
    <section data-structure="advice-columns" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} />
      <ul className={s.guide}>{items.map(([title, body], i) => <li key={i}><h3>{title}</h3><p>{body}</p></li>)}</ul>
    </section>
  );
};

const Promos: ExtraSectionComponent = ({ section, ctx }) => {
  const rows = pairs(section.props.items, 4);
  if (!rows.length) return null;
  return (
    <section className={s.promos} aria-label={String(section.props.title || "پیشنهادهای فروشگاه")}>
      {rows.map(([title, body, name], i) => <a key={i} href={listUrl(ctx, { category: findCategory(ctx, name)?.slug })}><strong>{title}</strong>{body && <span>{body}</span>}</a>)}
    </section>
  );
};

const CategoryRows: ExtraSectionComponent = ({ section, ctx }) => {
  const groups = ctx.data.categories.map((category) => ({ category, items: productsInCategory(ctx, category.id, Number(section.props.limit) || 6) }))
    .filter(({ items }) => items.length > 0).slice(0, Number(section.props.categories) || 3);
  if (!groups.length) return null;
  return <>{groups.map(({ category, items }) => (
    <section key={category.id} aria-labelledby={`${section.id}-${category.id}`}>
      <Head id={`${section.id}-${category.id}`} title={category.name} />
      <Trio ctx={ctx} items={items} />
      <More href={listUrl(ctx, { category: category.slug })}>همهٔ {category.name}</More>
    </section>
  ))}</>;
};

const Promises: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.promises} data-structure="service-line" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <ul>{rows.map((row, i) => <li key={i}><strong>{row.label}</strong>{row.value && <span>{row.value}</span>}</li>)}</ul>
    </section>
  );
};

/* ---------- listing and product ---------- */

function ListTitle({ ctx }: { ctx: RenderContext }) {
  const result = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  const title = grid?.type === "productGrid" ? grid.props.title : ctx.page.title;
  return (
    <div className={s.listTitle}>
      <h1>{result.q ? `جستجو: «${result.q}»` : result.category?.name ?? title}</h1>
      <p>{formatNumberFa(result.total)} محصول</p>
    </div>
  );
}

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="airy-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <Trio ctx={ctx} items={result.items} heading="h2" />
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. بازهٔ قیمت را بازتر کنید یا دستهٔ دیگری را ببینید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const category = categoryOf(ctx, p.categoryId);
  const related = relatedProducts(ctx, p, 3);
  return (
    <>
      <article className={s.detail} data-structure="single-column-product" aria-labelledby={section.id}>
        <header>
          {category && <a href={listUrl(ctx, { category: category.slug })}>{category.name}</a>}
          <h1 id={section.id}>{p.name}</h1>
        </header>
        <div className={s.gallery}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
        <div className={s.buy}>
          <p className={s.buyPrice}><Price product={p} /></p>
          {!inStock(p) && <p>این محصول فعلاً ناموجود است.</p>}
          <Variants product={p} />
          <div className={s.order}><OrderLinks ctx={ctx} product={p} /></div>
        </div>
        {p.description && <p className={s.lead}>{p.description}</p>}
        {p.specs.length > 0 && <div className={s.facts}><Specs product={p} full /></div>}
      </article>
      {related.length > 0 && (
        <section aria-labelledby="related-heading">
          <Head id="related-heading" title="کنار این محصول" />
          <Trio ctx={ctx} items={related} />
        </section>
      )}
    </>
  );
};

/* ---------- text pages ---------- */

const Text: SectionComponent<"richText"> = ({ ctx, section }) => {
  const main = ctx.page.type === "ABOUT" && ctx.page.sections.find((item) => item.type === "richText")?.id === section.id;
  const Title = main ? "h1" : "h2";
  return (
    <section className={s.text} data-main={main || undefined}>
      <Title>{section.props.title}</Title>
      <p>{section.props.body}</p>
      {main && ctx.data.categories.length > 0 && <Words ctx={ctx} limit={6} />}
    </section>
  );
};

const Story: SectionComponent<"imageText"> = ({ ctx, section }) => {
  const image = storyImage({ ctx, section });
  return (
    <section className={s.story} data-home-block="story">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.url} srcSet={image.srcSet} sizes={image.sizes} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />
      )}
      <h2>{section.props.title}</h2>
      <p>{section.props.body}</p>
    </section>
  );
};

const Contact: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "CONTACT" ? "h1" : "h2";
  const links = buildContactLinks(ctx.data.store.contact, ctx.data.store.social);
  return (
    <section className={s.contact} data-structure="contact-lines">
      <Title>{section.props.title}</Title>
      <p>{section.props.body}</p>
      {links.length > 0 && (
        <address><dl>{links.map((link) => <div key={link.kind}><dt>{link.label}</dt><dd>{link.href ? <a href={link.href}><bdi>{link.value}</bdi></a> : <bdi>{link.value}</bdi>}</dd></div>)}</dl></address>
      )}
    </section>
  );
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-home-block="action">
    <ActionArt ctx={ctx} />
    <h2>{section.props.title}</h2>
    <a className={s.pill} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a>
  </section>
);

export const sormehTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor, Layout,
  sections: {
    hero: Hero, featuredProducts: Featured, productGrid: Listing, productDetail: Detail,
    categoryFilter: ({ ctx }) => <div className={s.chips}><Filter ctx={ctx} /></div>,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "sormeh.categories": Needs, "sormeh.discovery": Needs, "sormeh.promos": Promos, "sormeh.categoryRows": CategoryRows, "sormeh.highlights": Promises,
    "sormeh.shelf": Shelf, "sormeh.campaign": Campaign, "sormeh.guide": Guide, "sormeh.spotlight": CloseUp,
  },
};

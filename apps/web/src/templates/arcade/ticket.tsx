import { formatNumberFa, formatToman } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { arcadeTicketTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontCategory, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import type { ReactNode } from "react";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { ActionArt } from "../kit/ActionArt";
import { CONTACT_ICON, Icon } from "../kit/icons";
import { Art, Brand, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, ProductPath, Skip, Sort, Stock, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./ticket.module.css";

/**
 * Arcade v5 (2026-12): a console menu with its own skeleton (no shared v4 landing layer). On wide screens the header is a column beside
 * the page that lists the platforms like a game menu; on phones it is a bar with a strip of platforms. The one bold element is the
 * ticket: a wide card with the facts of the code and a stub, behind a perforation, that carries the price.
 */

type Block = Parameters<ExtraSectionComponent>[0];

const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;
const inStock = (p: StorefrontProduct) => p.stockQuantity > 0;
const productsOf = (ctx: RenderContext, c: StorefrontCategory) => ctx.data.products.filter((p) => p.categoryId === c.id);
const pairs = (value: unknown, max: number) => String(value ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, max);
/** Facts that decide whether a code works on the buyer's account; the product page repeats them beside the price. */
const FIT = /پلتفرم|ریجن|منطقه|دستگاه/;

/* ---------- pieces ---------- */

function Cost({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  return (
    <p className={s.cost}>
      {off && (
        <span data-testid="price-discount">
          <span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del> <b>{formatNumberFa(off.percent)}٪<span className={s.sr}> تخفیف</span></b>
        </span>
      )}
      <strong>{productPriceLabel(product)}</strong>
      {product.deal && <span className={s.deal} title={product.deal.title}>شگفت‌انگیز</span>}
    </p>
  );
}

function Facts({ product, max }: { product: StorefrontProduct; max?: number }) {
  const rows = product.specs.slice(0, max);
  return rows.length ? <dl className={s.facts}>{rows.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl> : null;
}

/** The theme's product card: photo, facts, and a stub with stock and price that looks ready to tear off. */
function Ticket({ ctx, product, heading: Title = "h3" }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3" }) {
  return (
    <article className={s.ticket} data-available={inStock(product)}>
      <div className={s.art}><Art ctx={ctx} product={product} /></div>
      <div className={s.body}>
        <Title><a href={productHref(ctx, product)}>{product.name}</a></Title>
        <Facts product={product} max={4} />
      </div>
      <div className={s.stub}><Stock product={product} /><Cost product={product} /></div>
    </article>
  );
}

function Tickets({ ctx, items, heading, wide }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3"; wide?: boolean }) {
  return <ul className={s.tickets} data-structure="tickets" data-wide={wide || undefined}>{items.map((p) => <li key={p.id}><Ticket ctx={ctx} product={p} heading={heading} /></li>)}</ul>;
}

/** Small squares, like the item slots of a game: for picking something you already know. */
function Slots({ ctx, items }: { ctx: RenderContext; items: StorefrontProduct[] }) {
  return (
    <ul className={s.slots} data-structure="item-slots">
      {items.map((p) => (
        <li key={p.id} data-available={inStock(p)}><Art ctx={ctx} product={p} /><h3><a href={productHref(ctx, p)}>{p.name}</a></h3><p>{inStock(p) ? productPriceLabel(p) : "ناموجود"}</p></li>
      ))}
    </ul>
  );
}

function Head({ id, title, href, more }: { id: string; title: ReactNode; href?: string; more?: string }) {
  return <div className={s.head}><h2 id={id}>{title}</h2>{href && <a href={href}>{more}<Icon name="chevron" size={16} /></a>}</div>;
}

/** Every way to reach the shop, as large keys. */
function Channels({ ctx }: { ctx: RenderContext }) {
  const links = buildContactLinks(ctx.data.store.contact, ctx.data.store.social);
  if (!links.length) return null;
  return (
    <address className={s.channels}>{links.map((link) => {
      const text = <><Icon name={CONTACT_ICON[link.kind]} size={20} /><span>{link.label}<bdi>{link.value}</bdi></span></>;
      return link.href ? <a key={link.kind} href={link.href}>{text}</a> : <p key={link.kind}>{text}</p>;
    })}</address>
  );
}

/* ---------- chrome ---------- */

function SearchForm({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="نام بازی یا کارت" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button aria-label="جستجو"><Icon name="search" size={20} /></button>
    </form>
  );
}

function Platforms({ ctx }: { ctx: RenderContext }) {
  const listing = ctx.page.type === "PRODUCTS";
  // while browsing, choosing a platform keeps the search words and the order
  const { q, sort } = listing ? ctx.query : {};
  const here = ctx.product?.categoryId;
  return (
    <nav className={s.platforms} aria-label="پلتفرم‌ها">
      <ul>
        <li><a href={listUrl(ctx, { q, sort })} aria-current={listing && !ctx.query.category ? "page" : undefined}><span>همهٔ کالاها</span><small>{formatNumberFa(ctx.data.products.length)}</small></a></li>
        {ctx.data.categories.map((c) => (
          <li key={c.id}>
            <a href={listUrl(ctx, { category: c.slug, q, sort })} aria-current={listing && ctx.query.category === c.slug ? "page" : here === c.id ? "true" : undefined}>
              <span>{c.name}</span><small>{formatNumberFa(productsOf(ctx, c).length)}</small>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store } = ctx.data;
  const pages = navItems(ctx);
  const others = pages.filter((p) => p.type !== "PRODUCTS");
  // the contact page shows the same keys itself
  const support = !ctx.page.sections.some((section) => section.type === "contactInfo") && buildContactLinks(store.contact, store.social).length > 0;
  const list = (items: typeof pages) => <ul>{items.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>;
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="arcade-ticket">
      <Skip />
      <DropdownCloser />
      <header className={s.rail} data-structure="platform-column">
        <Brand ctx={ctx} />
        <div className={s.tools}>
          <ShopNav ctx={ctx} />
          <details className={s.menu} data-dropdown=""><summary><Icon name="menu" size={22} />منو</summary><nav aria-label="منوی فروشگاه">{list(others)}</nav></details>
        </div>
        <SearchForm ctx={ctx} />
        <Platforms ctx={ctx} />
        <nav className={s.pages} aria-label="منوی اصلی">{list(others)}</nav>
      </header>
      <main id="main" tabIndex={-1} className={s.main}><MissingHeading ctx={ctx} />{children}</main>
      <footer className={s.footer} data-structure="support-footer">
        {support && (
          <div className={s.support}>
            <div><Icon name="headset" size={34} /><p><strong>پشتیبانی</strong> برای فعال نشدن کد یا پیگیری سفارش</p></div>
            <Channels ctx={ctx} />
          </div>
        )}
        <div className={s.last}>
          <div><Brand ctx={ctx} />{store.description && <p>{store.description}</p>}</div>
          {list(pages)}
          <EnamadSeal enamad={store.enamad} />
        </div>
      </footer>
    </div>
  );
}

/* ---------- home ---------- */

const Band: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  return (
    <section className={s.band} data-structure="platform-band" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {buttonText && <a className={s.button} href={ctx.href(buttonLink)}>{buttonText}</a>}
      </div>
      <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>
    </section>
  );
};

/** One key per platform, with what the shop really has for it: how many products and the lowest price in stock. */
const Keys: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.categories.slice(0, Number(section.props.limit) || 8);
  if (!items.length) return null;
  const title = String(section.props.title || "");
  return (
    <section className={s.keys} data-structure="platform-keys" aria-label={title || "پلتفرم‌ها"}>
      {title && <h2>{title}</h2>}
      <ul>{items.map((c) => {
        const own = productsOf(ctx, c);
        const prices = own.filter((p) => inStock(p) && p.price > 0).map((p) => p.price);
        return (
          <li key={c.id}>
            <a href={listUrl(ctx, { category: c.slug })}>
              <Art ctx={ctx} product={own.find((p) => p.image)} />
              <span><strong>{c.name}</strong><small>{prices.length ? `از ${formatToman(Math.min(...prices))}` : `${formatNumberFa(own.length)} کالا`}</small></span>
            </a>
          </li>
        );
      })}</ul>
    </section>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={section.props.title} href={ctx.href("/products")} more="همهٔ کالاها" />
      <Tickets ctx={ctx} items={items} />
    </section>
  );
};

/** The way from payment to activation, one step higher each time. */
function Steps({ section, id }: { section: Block["section"]; id: string }) {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.steps} data-structure="level-steps" aria-labelledby={id}>
      <h2 id={id}>{String(section.props.title)}</h2>
      <ol>{rows.map((row, i) => <li key={i}><b aria-hidden="true">{formatNumberFa(i + 1)}</b><div><strong>{row.label}</strong>{row.value && <p>{row.value}</p>}</div></li>)}</ol>
      {Boolean(section.props.note) && <p>{String(section.props.note)}</p>}
    </section>
  );
}

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.golden} data-structure="big-ticket" aria-labelledby={`${section.id}-heading`}>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
      <div><h2 id={`${section.id}-heading`}>{String(title)}</h2>{Boolean(body) && <p>{String(body)}</p>}</div>
      {Boolean(action) && <div className={s.tear}><a href={listUrl(ctx, { category: pick?.slug })}>{String(action)}<Icon name="chevron" size={18} /></a></div>}
    </section>
  );
};

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return null;
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || inStock(p))).slice(0, Number(section.props.limit) || 6);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} href={listUrl(ctx, { category: category?.slug, available: section.props.availability === 1 || undefined })} more="دیدن همه" />
      <Slots ctx={ctx} items={items} />
    </section>
  );
};

/** One product from every platform, so a shopper sees the breadth of the shop in one row. */
const Spotlight: ExtraSectionComponent = ({ section, ctx }) => {
  const ready = ctx.data.products.filter(inStock);
  const items = ready.filter((p, i) => ready.findIndex((other) => other.categoryId === p.categoryId) === i).slice(0, Number(section.props.limit) || 3);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} />
      {Boolean(section.props.body) && <p className={s.lead}>{String(section.props.body)}</p>}
      <Slots ctx={ctx} items={items} />
    </section>
  );
};

const Guide: ExtraSectionComponent = ({ section }) => {
  const items = pairs(section.props.items, 8).filter(([, body]) => body);
  if (!items.length) return null;
  return (
    <section className={s.guide} data-structure="question-list" aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>
      <div>{items.map(([title, body], i) => <details key={i} open={i === 0}><summary>{title}<Icon name="chevron" size={18} /></summary><p>{body}</p></details>)}</div>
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
  const groups = ctx.data.categories.map((category) => ({ category, items: productsInCategory(ctx, category.id, Number(section.props.limit) || 8) }))
    .filter(({ items }) => items.length > 0).slice(0, Number(section.props.categories) || 3);
  if (!groups.length) return null;
  return <>{groups.map(({ category, items }) => (
    <section key={category.id} aria-labelledby={`${section.id}-${category.id}`}>
      <Head id={`${section.id}-${category.id}`} title={category.name} href={listUrl(ctx, { category: category.slug })} more={`همهٔ ${category.name}`} />
      <Tickets ctx={ctx} items={items} />
    </section>
  ))}</>;
};

const StatusLine: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.status} data-structure="status-line" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <dl>{rows.map((row, i) => <div key={i}><dt>{row.label}</dt>{row.value && <dd>{row.value}</dd>}</div>)}</dl>
    </section>
  );
};

/* ---------- listing and product ---------- */

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="ticket-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><p>{formatNumberFa(result.total)} کالا</p><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <Tickets ctx={ctx} items={result.items} heading="h2" wide />
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. پلتفرم دیگری را ببینید یا بازهٔ قیمت را بازتر کنید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

/** The platform of the list in large letters; it stands before the filters, so it is not part of the grid section. */
function ListTitle({ ctx }: { ctx: RenderContext }) {
  const { q, category } = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  return <h1 className={s.listTitle}>{q ? `جستجو: «${q}»` : category?.name ?? (grid?.type === "productGrid" ? grid.props.title : ctx.page.title)}</h1>;
}

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const related = relatedProducts(ctx, p, 6);
  const fit = p.specs.filter((row) => FIT.test(row.label)).slice(0, 3);
  const steps = ctx.data.pages.flatMap((page) => page.sections).find((item) => item.type === "arcade.steps");
  return (
    <>
      <ProductPath ctx={ctx} product={p} />
      <article className={s.detail} data-structure="ticket-purchase" aria-labelledby={section.id}>
        <h1 id={section.id}>{p.name}</h1>
        <div className={s.photo}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
        <aside className={s.buy} aria-label="خرید این کالا">
          <Stock product={p} />
          <p className={s.buyPrice}><Price product={p} /></p>
          {!inStock(p) && <p>این کالا فعلاً ناموجود است.</p>}
          <OrderLinks ctx={ctx} product={p} />
          {fit.length > 0 && (
            <div className={s.fit}>
              <h2>با حساب شما جور است؟</h2>
              <dl>{fit.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
            </div>
          )}
        </aside>
        <div className={s.info}>
          {p.description && <p>{p.description}</p>}
          {p.specs.length > 0 && <section aria-labelledby="facts-heading"><h2 id="facts-heading">مشخصات</h2><Facts product={p} /></section>}
          <Variants product={p} />
        </div>
        {steps && <Steps section={steps as Block["section"]} id="product-steps" />}
      </article>
      {related.length > 0 && <section aria-labelledby="related-heading"><Head id="related-heading" title="کالاهای مشابه" /><Slots ctx={ctx} items={related} /></section>}
    </>
  );
};

/* ---------- text pages ---------- */

const Text: SectionComponent<"richText"> = ({ ctx, section }) => {
  const main = ctx.page.type === "ABOUT" && ctx.page.sections.find((item) => item.type === "richText")?.id === section.id;
  const Title = main ? "h1" : "h2";
  return <section className={s.text}><Title>{section.props.title}</Title><p>{section.props.body}</p></section>;
};

const Story: SectionComponent<"imageText"> = ({ ctx, section }) => {
  const image = storyImage({ ctx, section });
  return (
    <section className={s.story} data-home-block="story">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.url} srcSet={image.srcSet} sizes={image.sizes} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />
      )}
      <div><h2>{section.props.title}</h2><p>{section.props.body}</p></div>
    </section>
  );
};

const Contact: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "CONTACT" ? "h1" : "h2";
  return <section className={s.text}><Title>{section.props.title}</Title><p>{section.props.body}</p><Channels ctx={ctx} /></section>;
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-home-block="action">
    <div><h2>{section.props.title}</h2><a className={s.button} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a></div>
    <ActionArt ctx={ctx} />
  </section>
);

export const arcadeTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor,
  Layout: ({ ctx, children }) => <Layout ctx={ctx}>{ctx.page.type === "PRODUCTS" && <ListTitle ctx={ctx} />}{children}</Layout>,
  sections: {
    hero: Band, featuredProducts: Featured, productGrid: Listing, productDetail: Detail,
    categoryFilter: ({ ctx }) => <div className={s.chips}><Filter ctx={ctx} /></div>,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "arcade.categories": Keys, "arcade.discovery": Keys, "arcade.promos": Promos, "arcade.categoryRows": CategoryRows, "arcade.highlights": StatusLine,
    "arcade.shelf": Shelf, "arcade.campaign": Campaign, "arcade.guide": Guide, "arcade.spotlight": Spotlight,
    "arcade.steps": ({ section }) => <Steps section={section} id={`${section.id}-heading`} />,
  },
};

import { formatNumberFa } from "@store-builder/shared/lib/money";
import { parseLabelLines, parseTable } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { categoryOf, featuredProducts, formTarget, imgSet, listProducts, listUrl, productsInCategory, relatedProducts, sectionImage } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { dookhtIssueTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { ActionArt } from "../kit/ActionArt";
import { Icon } from "../kit/icons";
import { Art, Brand, Contacts, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, Skip, Sort, Specs, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./issue.module.css";

/**
 * Dookht v5 (2026-12): a fashion magazine with its own skeleton (no shared v4 landing layer). A cover photo that fills the page under a
 * transparent header, photos that bleed to the edge, products in uneven sizes, and one bold element: very large type. Nothing is
 * rounded. The running stitch (dookht means sewn) appears only as the underline of links.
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
          <span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del> <b>{formatNumberFa(off.percent)}٪<span className={s.sr}> تخفیف</span></b>
        </span>
      )}
      {product.deal && <span className={s.deal} title={product.deal.title}>شگفت‌انگیز</span>}
    </p>
  );
}

/** The theme's product card: the photo, and one caption line under it like in a magazine. */
function Plate({ ctx, product, heading: Title = "h3" }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3" }) {
  return (
    <article className={s.plate} data-available={inStock(product)}>
      <figure>
        <Art ctx={ctx} product={product} />
        <figcaption><Title><a href={productHref(ctx, product)}>{product.name}</a></Title><Cost product={product} /></figcaption>
      </figure>
    </article>
  );
}

/** Six different places that repeat: no two neighbours have the same width, and rows do not share a base line. */
function Spread({ ctx, items, heading }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3" }) {
  return <ol className={s.spread} data-structure="uneven-spread">{items.map((p) => <li key={p.id}><Plate ctx={ctx} product={p} heading={heading} /></li>)}</ol>;
}

function SizeTable({ section, open }: { section: Block["section"]; open?: boolean }) {
  const table = parseTable(String(section.props.table ?? ""));
  if (!table) return null;
  return (
    <details className={s.sizes} data-structure="size-guide" open={open}>
      <summary>{String(section.props.title || "راهنمای سایز")}<Icon name="chevron" size={18} /></summary>
      <table>
        <thead><tr>{table.head.map((cell, i) => <th scope="col" key={i}>{cell}</th>)}</tr></thead>
        <tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => j ? <td key={j}>{cell}</td> : <th scope="row" key={j}>{cell}</th>)}</tr>)}</tbody>
      </table>
      {Boolean(section.props.intro) && <p>{String(section.props.intro)}</p>}
      {Boolean(section.props.note) && <p>{String(section.props.note)}</p>}
    </details>
  );
}

/* ---------- chrome ---------- */

function SearchForm({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در لباس‌ها" placeholder="دنبال چه لباسی هستید؟" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button>جستجو</button>
    </form>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store, categories } = ctx.data;
  const pages = navItems(ctx);
  const listing = ctx.page.type === "PRODUCTS";
  const cover = ctx.page.type === "HOME" && ctx.page.sections[0]?.type === "hero";
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="dookht-issue">
      <Skip />
      <DropdownCloser />
      <header className={s.header} data-over={cover || undefined} data-structure={cover ? "header-over-photo" : "plain-header"}>
        <Brand ctx={ctx} />
        <nav className={s.links} aria-label="منوی اصلی">
          {pages.filter((p) => p.type !== "HOME").map((p) => <a key={p.type} href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a>)}
        </nav>
        <div className={s.tools}>
          <details data-dropdown="">
            <summary aria-label="باز کردن جستجو"><Icon name="search" size={21} /></summary>
            <div className={s.curtain}><SearchForm ctx={ctx} /></div>
          </details>
          <ShopNav ctx={ctx} />
          <details className={s.menu} data-dropdown="">
            <summary>منو</summary>
            <nav className={s.curtain} aria-label="منوی فروشگاه">
              <ul>
                <li><a href={ctx.href("/products")} aria-current={listing && !ctx.query.category ? "page" : undefined}>همهٔ لباس‌ها</a></li>
                {categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={listing && ctx.query.category === c.slug ? "page" : undefined}>{c.name}</a></li>)}
              </ul>
              <ul>{pages.filter((p) => p.type !== "PRODUCTS").map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>
            </nav>
          </details>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={s.main}>
        <MissingHeading ctx={ctx} />
        {listing && <ListTitle ctx={ctx} />}
        {children}
      </main>
      <footer className={s.footer} data-structure="minimal-dark-footer">
        <div><Brand ctx={ctx} />{store.description && <p>{store.description}</p>}</div>
        <ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)}>{p.title}</a></li>)}</ul>
        <Contacts ctx={ctx} />
        <EnamadSeal enamad={store.enamad} />
      </footer>
    </div>
  );
}

/* ---------- home ---------- */

const Cover: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  // without any photo the cover is plain black: the light placeholder of the kit would swallow the white words
  const photo = sectionImage(ctx, imageId) ?? ctx.data.products.find((p) => p.image);
  return (
    <section className={s.cover} data-structure="full-page-cover" aria-labelledby={`${section.id}-heading`}>
      {photo && <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>}
      <div>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        <div>
          {subtitle && <p>{subtitle}</p>}
          {buttonText && <a className={s.paperButton} href={ctx.href(buttonLink)}>{buttonText}</a>}
        </div>
      </div>
    </section>
  );
};

/** Departments as clothes on a rail: tall photos that touch each other, from edge to edge. */
const Rail: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.categories.slice(0, Number(section.props.limit) || 6);
  if (!items.length) return null;
  const title = String(section.props.title || "");
  return (
    <section className={s.rail} data-structure="photo-rail" aria-label={title || "دسته‌ها"}>
      {title && <h2>{title}</h2>}
      <ul>{items.map((c) => (
        <li key={c.id}>
          <a href={listUrl(ctx, { category: c.slug })}>
            <Art ctx={ctx} product={ctx.data.products.find((p) => p.categoryId === c.id && p.image)} />
            <span>{c.name}</span>
          </a>
        </li>
      ))}</ul>
    </section>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <div className={s.head}><h2 id={`${section.id}-heading`}>{section.props.title}</h2><a href={ctx.href("/products")}>همهٔ لباس‌ها</a></div>
      <Spread ctx={ctx} items={items} />
    </section>
  );
};

/** The headline sits on strips of paper, so it stays readable where it runs over the photo, whatever the photo is. */
const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="headline-over-photo" aria-labelledby={`${section.id}-heading`}>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
      <h2 id={`${section.id}-heading`}><span>{String(title)}</span></h2>
      <div>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.button} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
      </div>
    </section>
  );
};

/** One piece from each department, then a second round when there are fewer departments than places. */
function outfit(ctx: RenderContext, limit: number) {
  const ready = ctx.data.products.filter((p) => inStock(p) && p.image);
  const first = ready.filter((p, i) => ready.findIndex((other) => other.categoryId === p.categoryId) === i);
  return [...first, ...ready.filter((p) => !first.includes(p))].slice(0, limit);
}

const Outfit: ExtraSectionComponent = ({ section, ctx }) => {
  const items = outfit(ctx, Number(section.props.limit) || 4);
  if (!items.length) return null;
  return (
    <section className={s.outfit} data-structure="outfit-credits" aria-labelledby={`${section.id}-heading`}>
      <div aria-hidden="true">{items.slice(0, 4).map((p) => <Art key={p.id} ctx={ctx} product={p} />)}</div>
      <div>
        <h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>
        {Boolean(section.props.body) && <p>{String(section.props.body)}</p>}
        <ul>{items.map((p) => <li key={p.id}><a href={productHref(ctx, p)}>{p.name}</a><span>{productPriceLabel(p)}</span></li>)}</ul>
      </div>
    </section>
  );
};

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return null;
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || inStock(p))).slice(0, Number(section.props.limit) || 6);
  if (!items.length) return null;
  return (
    <section className={s.strip} data-structure="edge-strip" aria-labelledby={`${section.id}-heading`}>
      <div className={s.head}><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2><a href={listUrl(ctx, { category: category?.slug })}>دیدن همه</a></div>
      <div tabIndex={0} role="group" aria-labelledby={`${section.id}-heading`}><ul>{items.map((p) => <li key={p.id}><Plate ctx={ctx} product={p} /></li>)}</ul></div>
    </section>
  );
};

const Guide: ExtraSectionComponent = ({ section }) => {
  const items = pairs(section.props.items, 6).filter(([, body]) => body);
  if (!items.length) return null;
  return (
    <section className={s.notes} data-structure="editor-notes" aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>
      <dl>{items.map(([title, body], i) => <div key={i}><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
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
      <div className={s.head}><h2 id={`${section.id}-${category.id}`}>{category.name}</h2><a href={listUrl(ctx, { category: category.slug })}>همهٔ {category.name}</a></div>
      <Spread ctx={ctx} items={items} />
    </section>
  ))}</>;
};

const Facts: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.facts} data-structure="fact-line" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <dl>{rows.map((row, i) => <div key={i}><dt>{row.label}</dt>{row.value && <dd>{row.value}</dd>}</div>)}</dl>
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
      <p>{formatNumberFa(result.total)} تکه</p>
    </div>
  );
}

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="magazine-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <Spread ctx={ctx} items={result.items} heading="h2" />
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. بازهٔ قیمت را بازتر کنید یا دستهٔ دیگری را ببینید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

/** Every photo of the product at its own proportions, one under the other. The first one is apart: on phones the buy panel follows it. */
function photosOf(ctx: RenderContext, product: StorefrontProduct) {
  return [product.image, ...(product.gallery ?? [])].flatMap((ref, i) => {
    const src = ref && ctx.mediaUrl(ref.key);
    if (!src) return [];
    return [
      // eslint-disable-next-line @next/next/no-img-element
      <img key={i} src={src} {...imgSet(ctx, ref, "large")} width={ref.width} height={ref.height} alt={i ? `${product.name} — تصویر ${formatNumberFa(i + 1)}` : product.name}
        loading={i ? "lazy" : "eager"} fetchPriority={i ? undefined : "high"} decoding="async" />,
    ];
  });
}

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const category = categoryOf(ctx, p.categoryId);
  const related = relatedProducts(ctx, p, 3);
  const guide = ctx.data.pages.find((page) => page.type === "PRODUCTS")?.sections.find((item) => item.type === "dookht.sizeGuide");
  const [first, ...rest] = photosOf(ctx, p);
  return (
    <>
      <article className={s.detail} data-structure="full-height-gallery" aria-labelledby={section.id}>
        <figure>{first ?? <Art ctx={ctx} product={p} />}</figure>
        <div className={s.panel}>
          {category && <a href={listUrl(ctx, { category: category.slug })}>{category.name}</a>}
          <h1 id={section.id}>{p.name}</h1>
          <p className={s.buyPrice}><Price product={p} /></p>
          {!inStock(p) && <p>این لباس فعلاً ناموجود است.</p>}
          {p.description && <p className={s.lead}>{p.description}</p>}
          <Variants product={p} />
          <div className={s.order}><OrderLinks ctx={ctx} product={p} /></div>
          {guide && <SizeTable section={guide as Block["section"]} open />}
          {p.specs.length > 0 && <Specs product={p} full />}
        </div>
        {rest.length > 0 && <div className={s.more} data-gallery="">{rest}</div>}
      </article>
      {related.length > 0 && (
        <section aria-labelledby="related-heading">
          <div className={s.head}><h2 id="related-heading">با این بپوشید</h2></div>
          <Spread ctx={ctx} items={related} />
        </section>
      )}
    </>
  );
};

/* ---------- text pages ---------- */

const Text: SectionComponent<"richText"> = ({ ctx, section }) => {
  const main = ctx.page.type === "ABOUT" && ctx.page.sections.find((item) => item.type === "richText")?.id === section.id;
  const Title = main ? "h1" : "h2";
  return <section className={s.text} data-main={main || undefined}><Title>{section.props.title}</Title><p>{section.props.body}</p></section>;
};

const Story: SectionComponent<"imageText"> = ({ ctx, section }) => {
  const image = storyImage({ ctx, section });
  return (
    <section className={s.story} data-home-block="story">
      <div><h2>{section.props.title}</h2><p>{section.props.body}</p></div>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.url} srcSet={image.srcSet} sizes={image.sizes} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />
      )}
    </section>
  );
};

const Contact: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "CONTACT" ? "h1" : "h2";
  const links = buildContactLinks(ctx.data.store.contact, ctx.data.store.social);
  return (
    <section className={s.contact} data-structure="contact-columns">
      <div><Title>{section.props.title}</Title><p>{section.props.body}</p></div>
      {links.length > 0 && (
        <address>{links.map((link) => <p key={link.kind}><span>{link.label}</span>{link.href ? <a href={link.href}><bdi>{link.value}</bdi></a> : <bdi>{link.value}</bdi>}</p>)}</address>
      )}
    </section>
  );
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-home-block="action">
    <h2>{section.props.title}</h2>
    <a className={s.paperButton} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a>
    <ActionArt ctx={ctx} />
  </section>
);

export const dookhtTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor, Layout,
  sections: {
    hero: Cover, featuredProducts: Featured, productGrid: Listing, productDetail: Detail,
    categoryFilter: ({ ctx }) => <div className={s.chips}><Filter ctx={ctx} /></div>,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "dookht.categories": Rail, "dookht.discovery": Rail, "dookht.promos": Promos, "dookht.categoryRows": CategoryRows, "dookht.highlights": Facts,
    "dookht.shelf": Shelf, "dookht.campaign": Campaign, "dookht.guide": Guide, "dookht.spotlight": Outfit,
    "dookht.sizeGuide": ({ section }) => <section><SizeTable section={section} /></section>,
  },
};

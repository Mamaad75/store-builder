import type { CSSProperties } from "react";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { categoryOf, featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { circuitSheetTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontCategory, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { ActionArt } from "../kit/ActionArt";
import { CONTACT_ICON, highlightIcon, Icon } from "../kit/icons";
import { Art, Brand, Contacts, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, Skip, Sort, Specs, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./sheet.module.css";

/**
 * Circuit v5 (2026-12): the store as a data sheet, with its own skeleton (no shared v4 landing layer). The one bold element is the hero:
 * traces of a circuit board run from the photo into the numbers of a real product. Everything after it is ruled and quiet: an index of
 * departments, spec rows (never upright cards), a comparison table and a price list.
 */

type Block = Parameters<ExtraSectionComponent>[0];
type Spec = StorefrontProduct["specs"][number];

const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;
const inStock = (p: StorefrontProduct) => p.stockQuantity > 0;

/* ---------- pieces ---------- */

/** "۱۴ اینچ" reads as a large number with a small unit; a value without a leading number stays one word. */
function Value({ text }: { text: string }) {
  const match = /^([\d۰-۹][\d۰-۹.,٫٬×]*)\s+(.+)$/.exec(text);
  return match ? <><b>{match[1]}</b> <small>{match[2]}</small></> : <b className={s.word}>{text}</b>;
}

const READOUT_SPECS = 4;

/** Large numbers side by side: the hero, the top of a product page and the about page all use this one form. */
function Readout({ specs }: { specs: Spec[] }) {
  return <dl className={s.readout}>{specs.map((spec, i) => <div key={i}><dt>{spec.label}</dt><dd><Value text={spec.value} /></dd></div>)}</dl>;
}

function StockLabel({ product }: { product: StorefrontProduct }) {
  return <span className={s.stock} data-available={inStock(product)}>{inStock(product) ? "موجود" : "ناموجود"}</span>;
}

function Cost({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  return (
    <p className={s.cost}>
      {off && (
        <span data-testid="price-discount">
          <span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del>
          <span className={s.off}>{formatNumberFa(off.percent)}٪<span className={s.sr}> تخفیف</span></span>
        </span>
      )}
      <strong>{productPriceLabel(product)}</strong>
      {product.deal && <span className={s.deal} title={product.deal.title}>شگفت‌انگیز</span>}
    </p>
  );
}

/** The theme's product card: one wide row of picture, name, a column of specs and the price. */
function SpecRow({ ctx, product, heading: Title = "h3" }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3" }) {
  return (
    <article className={s.specRow} data-available={inStock(product)}>
      <figure><Art ctx={ctx} product={product} /></figure>
      <div className={s.rowMain}>
        <Title><a href={productHref(ctx, product)}>{product.name}</a></Title>
        {product.description && <p>{product.description}</p>}
        <StockLabel product={product} />
      </div>
      {product.specs.length > 0 && <dl className={s.rowSpecs}>{product.specs.slice(0, 4).map((spec, i) => <div key={i}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>)}</dl>}
      <Cost product={product} />
    </article>
  );
}

function Rows({ ctx, items, heading }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3" }) {
  return <ul className={s.rows} data-structure="spec-rows">{items.map((p) => <li key={p.id}><SpecRow ctx={ctx} product={p} heading={heading} /></li>)}</ul>;
}

function Head({ id, title, body, more }: { id: string; title: string; body?: string; more?: string }) {
  return (
    <div className={s.head}>
      <h2 id={id}>{title}</h2>
      {body && <p>{body}</p>}
      {more && <a href={more} aria-label={`همهٔ ${title}`}>همه<Icon name="chevron" size={15} /></a>}
    </div>
  );
}

/* ---------- chrome ---------- */

function SearchBar({ ctx, label }: { ctx: RenderContext; label: string }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" aria-label={label} action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="نام یا مدل کالا" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button aria-label="جستجو"><Icon name="search" size={19} /></button>
    </form>
  );
}

function CategoryLinks({ ctx }: { ctx: RenderContext }) {
  return (
    <ul>
      <li><a href={ctx.href("/products")} aria-current={ctx.page.type === "PRODUCTS" && !ctx.query.category ? "page" : undefined}>همهٔ کالاها</a></li>
      {ctx.data.categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={ctx.query.category === c.slug ? "page" : undefined}>{c.name}</a></li>)}
    </ul>
  );
}

function Assurances({ items }: { items: string }) {
  const rows = parseLabelLines(items).slice(0, 6);
  if (!rows.length) return null;
  return <ul className={s.assurances}>{rows.map((row, i) => <li key={i}><Icon name={highlightIcon(row.label)} size={22} /><span><strong>{row.label}</strong>{row.value && <span>{row.value}</span>}</span></li>)}</ul>;
}

/** Off the home page the footer opens with the store's own service points (the home page shows them as a section). */
function FooterAssurances({ ctx }: { ctx: RenderContext }) {
  if (ctx.page.type === "HOME") return null;
  const section = ctx.data.pages.find((p) => p.type === "HOME")?.sections.find((item) => (item.type as string) === "circuit.highlights");
  const items = section && (section.props as Record<string, unknown>).items;
  return typeof items === "string" && items ? <div className={`${s.wrap} ${s.footStrip}`}><Assurances items={items} /></div> : null;
}

function Layout({ ctx, children }: LayoutProps) {
  const { store, categories } = ctx.data;
  const pages = navItems(ctx);
  const plain = pages.filter((p) => p.type !== "PRODUCTS" && p.type !== "HOME");
  const listing = ctx.page.type === "PRODUCTS";
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="circuit-sheet">
      <Skip />
      <DropdownCloser />
      <header className={s.header} data-structure="sticky-dark-bar">
        <div className={`${s.wrap} ${s.bar}`}>
          <details className={s.burger} data-dropdown="">
            <summary aria-label="منو"><Icon name="menu" size={22} /></summary>
            <div className={s.sheet}>
              <nav aria-label="منوی فروشگاه">
                <ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>
                {categories.length > 0 && <CategoryLinks ctx={ctx} />}
              </nav>
            </div>
          </details>
          <Brand ctx={ctx} />
          <nav className={s.links} aria-label="منوی اصلی">
            <details data-dropdown="">
              <summary aria-current={listing ? "page" : undefined}>کالاها<Icon name="chevron" size={14} /></summary>
              <div className={s.drop}><CategoryLinks ctx={ctx} /></div>
            </details>
            {plain.map((p) => <a key={p.type} href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a>)}
          </nav>
          <div className={s.tools}>
            <SearchBar ctx={ctx} label="جستجوی کالا" />
            <details className={s.burger} data-dropdown="">
              <summary aria-label="باز کردن جستجو"><Icon name="search" size={21} /></summary>
              <div className={s.sheet}><SearchBar ctx={ctx} label="جستجوی کالا در موبایل" /></div>
            </details>
            <ShopNav ctx={ctx} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={s.main}>
        <MissingHeading ctx={ctx} />
        {listing && <ListTitle ctx={ctx} />}
        {children}
      </main>
      <footer className={s.footer} data-structure="single-row-footer">
        <FooterAssurances ctx={ctx} />
        <div className={`${s.wrap} ${s.footRow}`}>
          <div><Brand ctx={ctx} />{store.description && <p>{store.description}</p>}</div>
          <nav aria-label="پیوندهای پایانی"><ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)}>{p.title}</a></li>)}</ul></nav>
          <Contacts ctx={ctx} />
          <EnamadSeal enamad={store.enamad} />
        </div>
      </footer>
    </div>
  );
}

/* ---------- home ---------- */

/** Board traces from the photo down to the numbers. Drawn once, wider than any screen, and cropped by the hero: pure decoration. */
const TRACES = [250, 480, 720, 960, 1200, 1460].map((end, i) => {
  const start = 48 + i * 24;
  const lane = 76 - i * 12;
  return { end, path: `M${start} 0V${lane - 10}l10 10H${end - 10}l10 10V100` };
});
function Traces() {
  return (
    <svg className={s.traces} width="1600" height="100" viewBox="0 0 1600 100" fill="none" aria-hidden="true">
      {TRACES.map(({ end, path }) => <g key={end}><path d={path} /><circle cx={end} cy="94" r="4" /></g>)}
    </svg>
  );
}

const Hero: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  // the numbers belong to a product of the store: the first available one that has specs
  const pick = ctx.data.products.find((p) => inStock(p) && p.specs.length >= 2) ?? ctx.data.products.find((p) => p.specs.length >= 2);
  return (
    <section className={s.hero} data-structure="readout-hero" aria-labelledby={`${section.id}-heading`}>
      <div className={s.heroTop}>
        <div>
          <h1 id={`${section.id}-heading`}>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {buttonText && <a className={s.lightButton} href={ctx.href(buttonLink)}>{buttonText}</a>}
        </div>
        <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>
        {pick && <Traces />}
      </div>
      {pick && (
        <div className={s.heroData}>
          <div className={s.wrap}>
            <a href={productHref(ctx, pick)} className={s.heroPick}>
              <span><Art ctx={ctx} product={pick} /></span>
              <span><strong>{pick.name}</strong><span>{productPriceLabel(pick)}</span></span>
            </a>
            <Readout specs={pick.specs.slice(0, READOUT_SPECS)} />
          </div>
        </div>
      )}
    </section>
  );
};

/** Departments as an index: ruled lines with the name, what is inside and a small picture. */
const Index: ExtraSectionComponent = ({ section, ctx }) => {
  const cats = ctx.data.categories.slice(0, Number(section.props.limit) || 8);
  if (!cats.length) return null;
  const title = String(section.props.title);
  const line = (c: StorefrontCategory) => {
    const items = ctx.data.products.filter((p) => p.categoryId === c.id);
    return (
      <li key={c.id}>
        <a href={listUrl(ctx, { category: c.slug })}>
          <span className={s.indexArt}><Art ctx={ctx} product={items.find((p) => p.image)} /></span>
          <span><strong>{c.name}</strong><span>{items.length ? `${formatNumberFa(items.length)} کالا` : "به‌زودی"}</span></span>
          <Icon name="chevron" size={18} />
        </a>
      </li>
    );
  };
  return (
    <section className={s.index} data-structure="department-index" aria-label={title || "دسته‌ها"}>
      {title && <h2>{title}</h2>}
      <ul>{cats.map(line)}</ul>
    </section>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={section.props.title} more={ctx.href("/products")} />
      <Rows ctx={ctx} items={items} />
    </section>
  );
};

/** The department whose products share the most spec labels: only products of one kind can be compared fairly. */
function comparable(ctx: RenderContext, limit: number) {
  let best: { items: StorefrontProduct[]; labels: string[] } | null = null;
  for (const category of ctx.data.categories) {
    const items = ctx.data.products.filter((p) => p.categoryId === category.id && p.specs.length > 0).slice(0, limit);
    if (items.length < 2) continue;
    const labels = [...new Set(items.flatMap((p) => p.specs.map((spec) => spec.label)))]
      .filter((label) => items.filter((p) => p.specs.some((spec) => spec.label === label)).length >= 2)
      .slice(0, 8);
    if (labels.length >= 2 && labels.length > (best?.labels.length ?? 0)) best = { items, labels };
  }
  return best;
}

const Comparison: ExtraSectionComponent = ({ section, ctx }) => {
  const found = comparable(ctx, Math.min(4, Math.max(2, Number(section.props.limit) || 3)));
  if (!found) return null;
  const { items, labels } = found;
  const value = (p: StorefrontProduct, label: string) => p.specs.find((spec) => spec.label === label)?.value ?? "—";
  const title = String(section.props.title);
  return (
    <section data-structure="comparison-table" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={title} body={String(section.props.body || "")} />
      <div className={s.scroller} tabIndex={0} role="region" aria-labelledby={`${section.id}-heading`}>
        <table className={s.compare} style={{ "--columns": items.length } as CSSProperties}>
          <thead><tr>
            <th scope="col">مشخصات</th>
            {items.map((p) => <th key={p.id} scope="col"><span><Art ctx={ctx} product={p} /></span><a href={productHref(ctx, p)}>{p.name}</a></th>)}
          </tr></thead>
          <tbody>
            {labels.map((label) => {
              const values = items.map((p) => value(p, label));
              return <tr key={label} data-differs={new Set(values).size > 1}><th scope="row">{label}</th>{values.map((v, i) => <td key={i}>{v}</td>)}</tr>;
            })}
            <tr data-differs="true"><th scope="row">قیمت</th>{items.map((p) => <td key={p.id}>{productPriceLabel(p)}</td>)}</tr>
          </tbody>
        </table>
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

/** A price list, the way phone and computer shops publish one: no pictures, a line per product. */
const PriceList: ExtraSectionComponent = ({ section, ctx }) => {
  const { items, category } = shelfItems({ section, ctx });
  if (!items.length) return null;
  const title = String(section.props.title);
  return (
    <section data-structure="price-list" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={title} more={listUrl(ctx, { category: category?.slug })} />
      <table className={s.priceList}>
        <thead><tr><th scope="col">کالا</th><th scope="col">مشخصات</th><th scope="col">موجودی</th><th scope="col">قیمت</th></tr></thead>
        <tbody>{items.map((p) => (
          <tr key={p.id}>
            <th scope="row"><a href={productHref(ctx, p)}>{p.name}</a></th>
            <td>{p.specs.slice(0, 3).map((spec) => spec.value).join("، ") || "—"}</td>
            <td><StockLabel product={p} /></td>
            <td>{productPriceLabel(p)}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="notched-panel" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.lightButton} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
      </div>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
    </section>
  );
};

const Guide: ExtraSectionComponent = ({ section }) => {
  const items = String(section.props.items ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title, body]) => title && body).slice(0, 6);
  if (!items.length) return null;
  return (
    <section className={s.guide} data-structure="checklist" aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>
      <ul>{items.map(([title, body], i) => <li key={i}><Icon name="check" size={20} /><div><h3>{title}</h3><p>{body}</p></div></li>)}</ul>
    </section>
  );
};

const Promos: ExtraSectionComponent = ({ section, ctx }) => {
  const rows = String(section.props.items ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, 4);
  if (!rows.length) return null;
  return (
    <section className={s.promos} aria-label={String(section.props.title || "پیشنهادهای فروشگاه")}>
      {rows.map(([title, body, name], i) => <a key={i} href={listUrl(ctx, { category: findCategory(ctx, name)?.slug })}><strong>{title}</strong>{body && <span>{body}</span>}<Icon name="chevron" size={18} /></a>)}
    </section>
  );
};

const CategoryRows: ExtraSectionComponent = ({ section, ctx }) => {
  const groups = ctx.data.categories.map((category) => ({ category, items: productsInCategory(ctx, category.id, Number(section.props.limit) || 4) }))
    .filter(({ items }) => items.length > 0).slice(0, Number(section.props.categories) || 3);
  if (!groups.length) return null;
  return <>{groups.map(({ category, items }) => (
    <section key={category.id} aria-labelledby={`${section.id}-${category.id}`}>
      <Head id={`${section.id}-${category.id}`} title={category.name} more={listUrl(ctx, { category: category.slug })} />
      <Rows ctx={ctx} items={items} />
    </section>
  ))}</>;
};

const Service: ExtraSectionComponent = ({ section }) => (
  <section className={s.service} data-structure="service-strip" aria-label={String(section.props.title || "خدمات فروشگاه")}><Assurances items={String(section.props.items ?? "")} /></section>
);

/* ---------- listing and product ---------- */

function ListTitle({ ctx }: { ctx: RenderContext }) {
  const result = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  const title = grid?.type === "productGrid" ? grid.props.title : ctx.page.title;
  return (
    <div className={s.listTitle}>
      <h1>{result.q ? `جستجو: «${result.q}»` : result.category?.name ?? title}</h1>
      <p>{formatNumberFa(result.total)} کالا</p>
    </div>
  );
}

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="technical-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <Rows ctx={ctx} items={result.items} heading="h2" />
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. بازهٔ قیمت را بازتر کنید یا دستهٔ دیگری را ببینید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

/**
 * Specs and description as two tabs without script: a pair of radio buttons. With only one of them there is nothing to switch.
 * Up to four specs already stand above in the readout, so the page then opens on the description instead of repeating them.
 */
function Tabs({ product, id }: { product: StorefrontProduct; id: string }) {
  const specs = product.specs.length > 0 && <Specs product={product} full />;
  const text = product.description && <p>{product.description}</p>;
  if (!specs || !text) return specs || text ? <section className={s.onlyPanel} aria-label="دربارهٔ کالا">{specs || <><h2>توضیح</h2>{text}</>}</section> : null;
  return (
    <section className={s.tabs} data-structure="spec-tabs" aria-label="دربارهٔ کالا">
      <input type="radio" name={`${id}-tab`} id={`${id}-specs`} defaultChecked={product.specs.length > READOUT_SPECS} /><label htmlFor={`${id}-specs`}>مشخصات</label>
      <input type="radio" name={`${id}-tab`} id={`${id}-text`} defaultChecked={product.specs.length <= READOUT_SPECS} /><label htmlFor={`${id}-text`}>توضیح</label>
      <div>{specs}</div>
      <div>{text}</div>
    </section>
  );
}

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const category = categoryOf(ctx, p.categoryId);
  const related = relatedProducts(ctx, p, 4);
  return (
    <>
      <article className={s.detail} data-structure="sticky-tech-gallery" aria-labelledby={section.id}>
        <div className={s.gallery}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
        <div className={s.panel}>
          <nav className={s.crumbs} aria-label="مسیر صفحه">
            <a href={ctx.href("/products")}>کالاها</a>
            {category && <><Icon name="chevron" size={13} /><a href={listUrl(ctx, { category: category.slug })}>{category.name}</a></>}
          </nav>
          <h1 id={section.id}>{p.name}</h1>
          {p.specs.length >= 2 && <Readout specs={p.specs.slice(0, READOUT_SPECS)} />}
          <div className={s.buy}>
            <p className={s.buyPrice}><Price product={p} /></p>
            <StockLabel product={p} />
            <Variants product={p} />
            <div className={s.order}><OrderLinks ctx={ctx} product={p} /></div>
          </div>
          <Tabs product={p} id={section.id} />
        </div>
      </article>
      {related.length > 0 && (
        <section aria-labelledby="related-heading">
          <Head id="related-heading" title="گزینه‌های دیگر" more={category ? listUrl(ctx, { category: category.slug }) : undefined} />
          <Rows ctx={ctx} items={related} />
        </section>
      )}
    </>
  );
};

/* ---------- text pages ---------- */

const Text: SectionComponent<"richText"> = ({ ctx, section }) => {
  const main = ctx.page.type === "ABOUT" && ctx.page.sections.find((item) => item.type === "richText")?.id === section.id;
  const Title = main ? "h1" : "h2";
  const { products, categories } = ctx.data;
  const facts = [["کالا", products.length], ["دسته", categories.length], ["آمادهٔ خرید", products.filter(inStock).length]] as const;
  return (
    <section className={s.text} data-main={main || undefined}>
      <Title>{section.props.title}</Title>
      <p>{section.props.body}</p>
      {main && products.length > 0 && <Readout specs={facts.map(([label, count]) => ({ label, value: formatNumberFa(count) }))} />}
    </section>
  );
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
    <section className={s.contact} data-structure="contact-board">
      <Title>{section.props.title}</Title>
      <p>{section.props.body}</p>
      {links.length > 0 && (
        <address><ul>{links.map((link) => (
          <li key={link.kind}><Icon name={CONTACT_ICON[link.kind]} size={24} /><span>{link.label}</span>{link.href ? <a href={link.href}><bdi>{link.value}</bdi></a> : <bdi>{link.value}</bdi>}</li>
        ))}</ul></address>
      )}
    </section>
  );
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-home-block="action">
    <div className={s.wrap}>
      <div><h2>{section.props.title}</h2><a className={s.lightButton} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a></div>
      <ActionArt ctx={ctx} />
    </div>
  </section>
);

export const circuitTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor, Layout,
  sections: {
    hero: Hero, featuredProducts: Featured, productGrid: Listing, productDetail: Detail,
    categoryFilter: ({ ctx }) => <div className={s.chips}><Filter ctx={ctx} /></div>,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "circuit.categories": Index, "circuit.discovery": Index, "circuit.promos": Promos, "circuit.categoryRows": CategoryRows, "circuit.highlights": Service,
    "circuit.shelf": PriceList, "circuit.campaign": Campaign, "circuit.guide": Guide, "circuit.spotlight": Comparison,
  },
};

import { formatNumberFa } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { categoryOf, featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { bazaarStallTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontCategory, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import AutoTrack from "../common/AutoTrack";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { CONTACT_ICON, highlightIcon, Icon } from "../kit/icons";
import { Art, Brand, Contacts, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, Skip, Sort, Specs, Stock, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./stall.module.css";

/**
 * Bazaar v5 (2026-12): a dense marketplace with its own skeleton (it does not use the shared v4 landing layer). The one bold element is
 * the market stall: the department row hangs under the header as an awning. Below it everything is quiet and tight: round departments, a
 * slim promotion band (never a big hero), two different shelves, a board of departments and a hairline grid of four columns.
 */

type Block = Parameters<ExtraSectionComponent>[0];

/** Departments shown in the header row; the rest stay in the "all departments" menu. */
const ROW_CATEGORIES = 8;

const countOf = (ctx: RenderContext, c: StorefrontCategory) => ctx.data.products.filter((p) => p.categoryId === c.id).length;
const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;

/* ---------- product pieces ---------- */

/** The percent off as a hanging price tag. A running flash deal says so next to it. */
function Tag({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  if (!off && !product.deal) return null;
  return (
    <span className={s.tags}>
      {off && <span className={s.tag}>{formatNumberFa(off.percent)}٪<span className={s.sr}> تخفیف</span></span>}
      {product.deal && <span className={s.dealTag} title={product.deal.title}>شگفت‌انگیز</span>}
    </span>
  );
}

function Cost({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  return (
    <p className={s.cost}>
      {off && <span className={s.was} data-testid="price-discount"><span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del></span>}
      <strong>{productPriceLabel(product)}</strong>
    </p>
  );
}

function Cell({ ctx, product, heading: Title = "h3", specs = false }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3"; specs?: boolean }) {
  const sold = product.stockQuantity <= 0;
  return (
    <article className={s.cell} data-available={!sold}>
      <div className={s.cellArt}><Art ctx={ctx} product={product} /><Tag product={product} /></div>
      <Title><a href={productHref(ctx, product)}>{product.name}</a></Title>
      {specs && <Specs product={product} />}
      <div className={s.cellFoot}>{sold ? <span className={s.sold}>ناموجود</span> : <Cost product={product} />}</div>
    </article>
  );
}

function Head({ id, title, more }: { id: string; title: string; more?: string }) {
  return (
    <div className={s.head}>
      <h2 id={id}>{title}</h2>
      {more && <a href={more} aria-label={`همهٔ ${title}`}>همه<Icon name="chevron" size={15} /></a>}
    </div>
  );
}

/* ---------- chrome ---------- */

function SearchBar({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="دنبال چه کالایی هستید؟" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      {ctx.data.categories.length > 1 && (
        <select name="category" aria-label="جستجو در دستهٔ" defaultValue={ctx.query.category ?? ""}>
          <option value="">همهٔ دسته‌ها</option>
          {ctx.data.categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
      )}
      <button aria-label="جستجو"><Icon name="search" size={20} /></button>
    </form>
  );
}

function Departments({ ctx }: { ctx: RenderContext }) {
  return (
    <ul className={s.departments}>
      <li><a href={ctx.href("/products")}>همهٔ کالاها<small>{formatNumberFa(ctx.data.products.length)}</small></a></li>
      {ctx.data.categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={ctx.query.category === c.slug ? "page" : undefined}>{c.name}<small>{formatNumberFa(countOf(ctx, c))}</small></a></li>)}
    </ul>
  );
}

/** The listing's own title band: above the filters, so the page opens with what is being shown and how much of it there is. */
function ListTitle({ ctx }: { ctx: RenderContext }) {
  const result = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  const title = grid?.type === "productGrid" ? grid.props.title : ctx.page.title;
  return (
    <div className={s.listTitle}>
      <nav aria-label="مسیر صفحه" className={s.crumbs}><a href={ctx.href("/")}>خانه</a><span aria-hidden="true">/</span>{result.category ? <><a href={ctx.href("/products")}>محصولات</a><span aria-hidden="true">/</span><span aria-current="page">{result.category.name}</span></> : <span aria-current="page">محصولات</span>}</nav>
      <h1>{result.q ? `جستجو: «${result.q}»` : result.category?.name ?? title}</h1>
      <p>{formatNumberFa(result.total)} کالا</p>
    </div>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store, categories } = ctx.data;
  const pages = navItems(ctx);
  const contact = pages.find((p) => p.type === "CONTACT");
  const others = pages.filter((p) => p.type !== "PRODUCTS" && p.type !== "CONTACT");
  const listing = ctx.page.type === "PRODUCTS";
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="bazaar-stall">
      <Skip />
      <DropdownCloser />
      <header className={s.header}>
        <div className={`${s.wrap} ${s.masthead}`}>
          <details className={s.burger} data-dropdown="">
            <summary aria-label="دسته‌ها و صفحات"><Icon name="menu" size={22} /></summary>
            <nav className={s.sheet} aria-label="منوی فروشگاه">
              <ul className={s.sheetPages}>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>
              {categories.length > 0 && <><p>دسته‌های کالا</p><Departments ctx={ctx} /></>}
            </nav>
          </details>
          <Brand ctx={ctx} />
          <SearchBar ctx={ctx} />
          <div className={s.tools}>
            {contact && <a className={s.support} href={ctx.href(contact.path)} aria-current={contact.current ? "page" : undefined}><Icon name="headset" size={20} />{contact.title}</a>}
            <ShopNav ctx={ctx} />
          </div>
        </div>
      </header>
      <div className={s.awning} data-structure="stall-awning">
        <nav className={`${s.wrap} ${s.row}`} aria-label="دسته‌بندی کالاها">
          <details className={s.all} data-dropdown="">
            <summary><Icon name="grid" size={17} />همهٔ دسته‌ها</summary>
            <div className={s.mega}><Departments ctx={ctx} /></div>
          </details>
          {categories.length > 0 && <ul className={s.rowCats}>{categories.slice(0, ROW_CATEGORIES).map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={ctx.query.category === c.slug ? "page" : undefined}>{c.name}</a></li>)}</ul>}
          <ul className={s.rowPages}>{others.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>
        </nav>
      </div>
      <main id="main" tabIndex={-1} className={`${s.wrap} ${s.main}`}>
        <MissingHeading ctx={ctx} />
        {listing && <ListTitle ctx={ctx} />}
        {children}
      </main>
      <footer className={s.footer} data-structure="dense-footer">
        <div className={`${s.wrap} ${s.footGrid}`}>
          <div className={s.footAbout}><Brand ctx={ctx} />{store.description && <p>{store.description}</p>}<EnamadSeal enamad={store.enamad} /></div>
          <nav aria-label="صفحه‌های فروشگاه"><h2>فروشگاه</h2><ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)}>{p.title}</a></li>)}</ul></nav>
          {categories.length > 0 && <nav aria-label="دسته‌ها در پایین صفحه" className={s.footCats}><h2>دسته‌ها</h2><ul>{categories.slice(0, 12).map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}</a></li>)}</ul></nav>}
          {buildContactLinks(store.contact, store.social).length > 0 && <div><h2>ارتباط با ما</h2><Contacts ctx={ctx} /></div>}
        </div>
        <p className={s.copyright}>© {store.name}</p>
      </footer>
    </div>
  );
}

/* ---------- home ---------- */

const Circles: ExtraSectionComponent = ({ section, ctx }) => {
  const cats = ctx.data.categories.slice(0, Number(section.props.limit) || 12);
  if (!cats.length) return null;
  return (
    <nav className={s.circles} data-structure="category-circles" aria-label={String(section.props.title || "دسته‌ها")}>
      <ul>{cats.map((c) => (
        <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>
          <span><Art ctx={ctx} product={ctx.data.products.find((p) => p.categoryId === c.id && p.image)} /></span>{c.name}
        </a></li>
      ))}</ul>
    </nav>
  );
};

const Band: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  return (
    <section className={s.band} data-structure="slim-band" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {buttonText && <a className={s.bandAction} href={ctx.href(buttonLink)}>{buttonText}<Icon name="chevron" size={16} /></a>}
      <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>
    </section>
  );
};

function shelfItems({ section, ctx }: Block) {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return { category, items: [] };
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || p.stockQuantity > 0));
  return { category, items: items.slice(0, Number(section.props.limit) || 10) };
}

/** A row of full cards that slides sideways. */
const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const { items, category } = shelfItems({ section, ctx });
  if (!items.length) return null;
  const title = String(section.props.title);
  return (
    <section className={s.shelf} data-structure="card-shelf" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={title} more={listUrl(ctx, { category: category?.slug })} />
      <AutoTrack className={s.track} label={title} interval={6500}>{items.map((p) => <li key={p.id}><Cell ctx={ctx} product={p} /></li>)}</AutoTrack>
    </section>
  );
};

function Line({ ctx, product }: { ctx: RenderContext; product: StorefrontProduct }) {
  return (
    <a className={s.line} href={productHref(ctx, product)}>
      <span className={s.lineArt}><Art ctx={ctx} product={product} /></span>
      <span className={s.lineText}>
        <span className={s.lineName}>{product.name}</span>
        {product.stockQuantity > 0 ? <strong>{productPriceLabel(product)}</strong> : <span className={s.sold}>ناموجود</span>}
      </span>
      <Tag product={product} />
    </a>
  );
}

/** The selected products as a tight list, three to a column; the columns slide sideways. */
const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section className={s.lines} data-structure="column-list" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={section.props.title} more={ctx.href("/products")} />
      <ul tabIndex={0} aria-labelledby={`${section.id}-heading`}>{items.map((p) => <li key={p.id}><Line ctx={ctx} product={p} /></li>)}</ul>
    </section>
  );
};

/** One panel per department with up to four of its products as pictures. A department with one product fills its panel. */
const Board: ExtraSectionComponent = ({ section, ctx }) => {
  const groups = ctx.data.categories
    .map((category) => ({ category, items: productsInCategory(ctx, category.id, 4) }))
    .filter(({ items }) => items.length > 0)
    .sort((a, b) => b.items.length - a.items.length) // fuller departments first (stable: ties keep the store's order)
    .slice(0, Number(section.props.categories) || 3);
  if (!groups.length) return null;
  return (
    <section className={s.board} data-structure="department-board" aria-label="کالاهای هر دسته">
      {groups.map(({ category, items }) => (
        <div key={category.id} className={s.panel}>
          <h2>{category.name}</h2>
          <ul data-count={items.length}>{items.map((p) => <li key={p.id}><a href={productHref(ctx, p)} aria-label={p.name}><Art ctx={ctx} product={p} /></a></li>)}</ul>
          <a className={s.panelMore} href={listUrl(ctx, { category: category.slug })}>دیدن {category.name}<Icon name="chevron" size={15} /></a>
        </div>
      ))}
    </section>
  );
};

const Promos: ExtraSectionComponent = ({ section, ctx }) => {
  const rows = String(section.props.items ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, 4);
  if (!rows.length) return null;
  return (
    <section className={s.promos} data-structure="paired-offers" aria-label={String(section.props.title || "پیشنهادهای فروشگاه")}>
      {rows.map(([title, body, name], i) => {
        const category = findCategory(ctx, name);
        const product = category && ctx.data.products.findLast((p) => p.categoryId === category.id && p.image);
        return (
          <a key={i} href={listUrl(ctx, { category: category?.slug })}>
            <span><strong>{title}</strong>{body && <span>{body}</span>}</span>
            {product && <figure><Art ctx={ctx} product={product} /></figure>}
          </a>
        );
      })}
    </section>
  );
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="offer-strip" aria-labelledby={`${section.id}-heading`}>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
      </div>
      {Boolean(action) && <a className={s.button} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
    </section>
  );
};

/** Buying steps: a real sequence, so a numbered list. */
const Guide: ExtraSectionComponent = ({ section }) => {
  const items = String(section.props.items ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title, body]) => title && body).slice(0, 6);
  if (!items.length) return null;
  return (
    <section className={s.guide} data-structure="buying-steps" aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>
      <ol>{items.map(([title, body], i) => <li key={i}><h3>{title}</h3><p>{body}</p></li>)}</ol>
    </section>
  );
};

const Spotlight: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.products.filter((p) => p.stockQuantity > 0).slice(0, Number(section.props.limit) || 3);
  if (!items.length) return null;
  return (
    <section className={s.spotlight} aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} />
      {Boolean(section.props.body) && <p>{String(section.props.body)}</p>}
      <ul>{items.map((p) => <li key={p.id}><Line ctx={ctx} product={p} /></li>)}</ul>
    </section>
  );
};

const Service: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.service} data-structure="service-strip" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <ul>{rows.map((row, i) => <li key={i}><Icon name={highlightIcon(row.label)} size={24} /><span><strong>{row.label}</strong>{row.value && <span>{row.value}</span>}</span></li>)}</ul>
    </section>
  );
};

/* ---------- listing and product ---------- */

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="hairline-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><Icon name="sort" size={18} /><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <ul className={s.grid} data-columns="4">{result.items.map((p) => <li key={p.id}><Cell ctx={ctx} product={p} heading="h2" specs /></li>)}</ul>
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. فیلترها را کمتر کنید یا همهٔ کالاها را ببینید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const category = categoryOf(ctx, p.categoryId);
  const related = relatedProducts(ctx, p, 8);
  return (
    <>
      <nav className={s.crumbs} aria-label="مسیر صفحه">
        <a href={ctx.href("/")}>خانه</a><span aria-hidden="true">/</span>
        {category ? <a href={listUrl(ctx, { category: category.slug })}>{category.name}</a> : <a href={ctx.href("/products")}>محصولات</a>}
        <span aria-hidden="true">/</span><span aria-current="page">{p.name}</span>
      </nav>
      <article className={s.detail} data-structure="three-column-product" aria-labelledby={section.id}>
        <div className={s.gallery}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
        <h1 id={section.id}>{p.name}</h1>
        <aside className={s.buy} aria-label="خرید این کالا">
          <Stock product={p} />
          <p className={s.buyPrice}><Price product={p} /></p>
          <OrderLinks ctx={ctx} product={p} />
          <ul>
            <li><Icon name="truck" size={19} />هزینهٔ ارسال پس از نوشتن نشانی حساب می‌شود.</li>
            <li><Icon name="shield" size={19} />سفارش را از حساب کاربری پیگیری کنید.</li>
          </ul>
        </aside>
        <div className={s.info}>
          {p.description && <p>{p.description}</p>}
          <Variants product={p} />
          {p.specs.length > 0 && <Specs product={p} full />}
        </div>
      </article>
      {related.length > 0 && (
        <section className={s.shelf} aria-labelledby="related-heading">
          <Head id="related-heading" title="کالاهای مشابه" more={category ? listUrl(ctx, { category: category.slug }) : undefined} />
          <ul className={s.track} tabIndex={0} aria-labelledby="related-heading">{related.map((item) => <li key={item.id}><Cell ctx={ctx} product={item} /></li>)}</ul>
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
    <section className={main ? s.about : s.text}>
      <div><Title>{section.props.title}</Title><p>{section.props.body}</p></div>
      {main && ctx.data.categories.length > 0 && <aside aria-label="دسته‌های فروشگاه"><Departments ctx={ctx} /></aside>}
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
      <div><h2>{section.props.title}</h2><p>{section.props.body}</p></div>
    </section>
  );
};

const Contact: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "CONTACT" ? "h1" : "h2";
  const links = buildContactLinks(ctx.data.store.contact, ctx.data.store.social);
  return (
    <section className={s.contact} data-structure="contact-table">
      <div><Title>{section.props.title}</Title><p>{section.props.body}</p></div>
      {links.length > 0 && (
        <address><ul>{links.map((link) => (
          <li key={link.kind}><Icon name={CONTACT_ICON[link.kind]} size={20} /><span>{link.label}</span>{link.href ? <a href={link.href}><bdi>{link.value}</bdi></a> : <bdi>{link.value}</bdi>}</li>
        ))}</ul></address>
      )}
    </section>
  );
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-home-block="action"><h2>{section.props.title}</h2><a className={s.button} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a></section>
);

export const bazaarTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor, Layout,
  sections: {
    hero: Band, featuredProducts: Featured, productGrid: Listing, productDetail: Detail,
    categoryFilter: ({ ctx }) => <div className={s.chips}><Filter ctx={ctx} /></div>,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "bazaar.categories": Circles, "bazaar.discovery": Circles, "bazaar.promos": Promos, "bazaar.categoryRows": Board, "bazaar.highlights": Service,
    "bazaar.shelf": Shelf, "bazaar.campaign": Campaign, "bazaar.guide": Guide, "bazaar.spotlight": Spotlight,
  },
};

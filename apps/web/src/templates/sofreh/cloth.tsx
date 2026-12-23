import { formatNumberFa, formatToman } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { sofrehClothTheme as definition } from "@store-builder/shared/templates/kit/themes";
import { productDiscount, productPriceLabel, type StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import type { ReactNode } from "react";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import ShopNav from "../commerce/ShopNav";
import { navItems } from "../engine/theme-vars";
import { CONTACT_ICON, Icon } from "../kit/icons";
import { Art, Brand, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, ProductPath, Skip, Sort, Stock, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./cloth.module.css";

/**
 * Sofreh v6 (2026-12): coffee beans and brewing tools, laid out as a list on a cloth ("sofreh"). The one bold element is the cloth itself:
 * a white sheet with a woven stripe and a fringe, on which round photos stand like dishes and dotted leaders run from a name to its price.
 */

type Block = Parameters<ExtraSectionComponent>[0];
type Heading = "h2" | "h3" | "h4";

const inStock = (p: StorefrontProduct) => p.stockQuantity > 0;
const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;
const pairs = (value: unknown, max: number) => String(value ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, max);
const contacts = (ctx: RenderContext) => buildContactLinks(ctx.data.store.contact, ctx.data.store.social);

const ROAST = /رست|برشت/;
/** Roast level 1 (light) to 5 (dark), read from the product's own spec; null when it states none. */
function roastOf(p: StorefrontProduct): { level: number; text: string } | null {
  const text = p.specs.find((row) => ROAST.test(row.label))?.value;
  if (!text) return null;
  const light = /روشن/.test(text), medium = /متوسط/.test(text), dark = /تیره|دارک/.test(text);
  const level = light ? (medium ? 2 : 1) : dark ? (medium ? 4 : 5) : medium ? 3 : 0;
  return level ? { level, text } : null;
}

/* ---------- the list ---------- */

const Leader = () => <i className={s.leader} aria-hidden="true" />;

/** The unit is written once above the list, so a line stays short; screen readers still hear it with every price. */
function Cost({ product }: { product: StorefrontProduct }) {
  const off = productDiscount(product);
  return (
    <span className={s.cost}>
      {off && <span data-testid="price-discount"><span className={s.sr}>قیمت قبل از تخفیف: </span><del>{formatNumberFa(off.compareAt)}</del> </span>}
      <strong>{productPriceLabel(product).replace(/ تومان$/, "")}<span className={s.sr}> تومان</span></strong>
    </span>
  );
}

function Line({ ctx, product, heading: Title }: { ctx: RenderContext; product: StorefrontProduct; heading: Heading }) {
  const roast = roastOf(product);
  const off = productDiscount(product);
  const facts = product.specs.filter((row) => !ROAST.test(row.label)).slice(0, 2).map((row) => row.value).join(" · ");
  return (
    <article className={s.line} data-available={inStock(product)}>
      <div className={s.dish}><Art ctx={ctx} product={product} /></div>
      <div className={s.words}>
        <div className={s.row}><Title><a href={productHref(ctx, product)}>{product.name}</a></Title><Leader /><Cost product={product} /></div>
        <p className={s.facts}>
          {facts && <span>{facts}</span>}
          {roast && <span className={s.roast} data-level={roast.level}>رست {roast.text}</span>}
          {off && <b>{formatNumberFa(off.percent)}٪ تخفیف</b>}
          {product.deal && <b title={product.deal.title}>شگفت‌انگیز</b>}
          {!inStock(product) && <span>ناموجود</span>}
        </p>
      </div>
    </article>
  );
}

/** Products under the name of their category, in the order the store gave them; a sorted or searched list stays one run. */
function Lines({ ctx, items, grouped, wide }: { ctx: RenderContext; items: StorefrontProduct[]; grouped: boolean; wide?: boolean }) {
  const names = new Map(ctx.data.categories.map((c) => [c.id, c.name]));
  const keys = grouped ? [...new Set(items.map((p) => p.categoryId ?? ""))] : [];
  // on the home page the list stands under an h2, on its own page straight under the h1
  const [Group, Item]: [Heading, Heading] = wide ? ["h2", "h3"] : ["h3", "h4"];
  const list = (own: StorefrontProduct[], heading: Heading) => <ul>{own.map((p) => <li key={p.id}><Line ctx={ctx} product={p} heading={heading} /></li>)}</ul>;
  return (
    <div className={s.lines} data-structure="dotted-list" data-wide={wide || undefined}>
      {keys.length > 1
        ? keys.map((key) => <div key={key} className={s.group}><Group>{names.get(key) ?? "دیگر کالاها"}</Group>{list(items.filter((p) => (p.categoryId ?? "") === key), Item)}</div>)
        : <div className={s.group}>{list(items, Group)}</div>}
    </div>
  );
}

/** The cloth: whatever is laid on it stands between two woven stripes and two fringes. */
function Cloth({ children }: { children: ReactNode }) {
  return <div className={s.cloth}><div>{children}</div></div>;
}

function Dishes({ ctx, items, set }: { ctx: RenderContext; items: StorefrontProduct[]; set?: boolean }) {
  return (
    <ul className={s.dishes} data-set={set || undefined}>
      {items.map((p) => <li key={p.id} data-available={inStock(p)}><div className={s.dish}><Art ctx={ctx} product={p} /></div><h3><a href={productHref(ctx, p)}>{p.name}</a></h3><p>{inStock(p) ? productPriceLabel(p) : "ناموجود"}</p></li>)}
    </ul>
  );
}

/* ---------- chrome ---------- */

/** Phone and WhatsApp, the two ways to order by talking; `full` adds every other way to reach the shop. */
function Reach({ ctx, full }: { ctx: RenderContext; full?: boolean }) {
  const links = contacts(ctx).filter((link) => (full ? link.kind !== "address" : link.kind === "phone" || link.kind === "whatsapp"));
  if (!links.length) return null;
  return (
    <ul className={full ? s.ways : s.reach}>{links.map((link) => (
      <li key={link.kind}><a href={link.href} data-kind={link.kind}><Icon name={CONTACT_ICON[link.kind]} size={20} />{!full && link.kind === "whatsapp" ? "سفارش در واتساپ" : <><span className={full ? undefined : s.sr}>{link.label} </span><bdi>{link.value}</bdi></>}</a></li>
    ))}</ul>
  );
}

function Address({ ctx }: { ctx: RenderContext }) {
  const address = contacts(ctx).find((link) => link.kind === "address")?.value;
  if (!address) return null;
  return (
    <div className={s.address}>
      <p><Icon name="pin" size={26} /><span>{address}</span></p>
      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">دیدن روی نقشه<span className={s.sr}> (زبانهٔ جدید)</span></a>
    </div>
  );
}

function SearchForm({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} method="get" className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="نام قهوه یا ابزار" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button aria-label="جستجو"><Icon name="search" size={20} /></button>
    </form>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store } = ctx.data;
  const pages = navItems(ctx);
  const list = <ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}</ul>;
  // the contact page shows the address and the ways to reach the shop itself
  const reach = !ctx.page.sections.some((section) => section.type === "contactInfo");
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="sofreh-cloth">
      <Skip />
      <DropdownCloser />
      <header className={s.header} data-structure="order-line">
        <Brand ctx={ctx} />
        <nav className={s.pages} aria-label="منوی اصلی">{list}</nav>
        <div className={s.tools}>
          <ShopNav ctx={ctx} />
          <details className={s.menu} data-dropdown=""><summary><Icon name="menu" size={22} />منو</summary><nav aria-label="منوی فروشگاه">{list}</nav></details>
        </div>
        <Reach ctx={ctx} />
      </header>
      <main id="main" tabIndex={-1} className={s.main}><MissingHeading ctx={ctx} />{children}</main>
      <footer className={s.footer} data-structure="address-footer">
        {reach && <Address ctx={ctx} />}
        {reach && <Reach ctx={ctx} full />}
        {ctx.data.categories.length > 0 && (
          <nav className={s.shelves} aria-label="دسته‌های فروشگاه">
            <ul>{ctx.data.categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}<Leader />{formatNumberFa(ctx.data.products.filter((p) => p.categoryId === c.id).length)} کالا</a></li>)}</ul>
          </nav>
        )}
        <div className={s.last}>
          <div><Brand ctx={ctx} />{store.description && <p>{store.description}</p>}</div>
          {list}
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
    <section className={s.band} data-structure="roast-band" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {buttonText && <a className={s.button} href={ctx.href(buttonLink)}>{buttonText}</a>}
      </div>
      <figure><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>
    </section>
  );
};

/** The categories as words, the way a list opens with its chapters. */
const Chapters: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.categories.slice(0, Number(section.props.limit) || 8);
  if (!items.length) return null;
  const title = String(section.props.title || "");
  return (
    <nav className={s.chapters} data-structure="chapter-words" aria-label={title || "دسته‌ها"}>
      {title && <h2>{title}</h2>}
      <ul>{items.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}</a></li>)}</ul>
    </nav>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <Cloth>
        <div className={s.head}><h2 id={`${section.id}-heading`}>{section.props.title}</h2><p>قیمت‌ها به تومان</p></div>
        <Lines ctx={ctx} items={items} grouped />
        <a className={s.more} href={ctx.href("/products")}>همهٔ {formatNumberFa(ctx.data.products.length)} کالا<Icon name="chevron" size={18} /></a>
      </Cloth>
    </section>
  );
};

/** One product of every category, and what they cost together. */
const StarterSet: ExtraSectionComponent = ({ section, ctx }) => {
  const ready = ctx.data.products.filter((p) => inStock(p) && p.price > 0);
  const items = ctx.data.categories.flatMap((c) => ready.find((p) => p.categoryId === c.id) ?? []).slice(0, Number(section.props.limit) || 3);
  if (!items.length) return null;
  return (
    <section className={s.set} data-structure="starter-set" aria-labelledby={`${section.id}-heading`}>
      <div className={s.head}><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>{Boolean(section.props.body) && <p>{String(section.props.body)}</p>}</div>
      {/* a sum of circles reads well up to four; more than that is an ordinary shelf */}
      <Dishes ctx={ctx} items={items} set={items.length <= 4} />
      {items.length > 1 && <p className={s.sum}><span>جمع این {formatNumberFa(items.length)} قلم</span><Leader /><strong>{formatToman(items.reduce((sum, p) => sum + p.price, 0))}</strong></p>}
    </section>
  );
};

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return null;
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || inStock(p))).slice(0, Number(section.props.limit) || 6);
  if (!items.length) return null;
  return (
    <section data-structure="dishes" aria-labelledby={`${section.id}-heading`}>
      <div className={s.head}><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2><a href={listUrl(ctx, { category: category?.slug, available: section.props.availability === 1 || undefined })}>دیدن همه<Icon name="chevron" size={16} /></a></div>
      <Dishes ctx={ctx} items={items} />
    </section>
  );
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="half-plate" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.button} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
      </div>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
    </section>
  );
};

/** Recipes: read side by side, since a shopper compares the ways to brew. */
function Recipes({ section, id }: { section: Block["section"]; id: string }) {
  const items = pairs(section.props.items, 8).filter(([, body]) => body);
  if (!items.length) return null;
  return (
    <section className={s.recipes} data-structure="recipe-columns" aria-labelledby={id}>
      <h2 id={id}>{String(section.props.title)}</h2>
      <dl>{items.map(([title, body], i) => <div key={i}><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
    </section>
  );
}

/** Rows of "label: value" with leaders: the hours board, and a price list the shop types itself. */
function Rows({ section }: Pick<Block, "section">) {
  const rows = parseLabelLines(String(section.props.items ?? ""));
  return <><dl className={s.rows}>{rows.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>{Boolean(section.props.note) && <p>{String(section.props.note)}</p>}</>;
}

const Hours: ExtraSectionComponent = ({ section, ctx }) => (
  <section className={s.board} data-structure="hours-board" aria-labelledby={`${section.id}-heading`}>
    <div><Icon name="clock" size={30} /><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>{ctx.page.type !== "CONTACT" && <Reach ctx={ctx} />}</div>
    <div><Rows section={section} /></div>
  </section>
);

const PriceList: ExtraSectionComponent = ({ section }) => (
  <section data-structure="typed-list" aria-labelledby={`${section.id}-heading`}>
    <Cloth><div className={s.typed}><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2><Rows section={section} /></div></Cloth>
  </section>
);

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
      <div className={s.head}><h2 id={`${section.id}-${category.id}`}>{category.name}</h2><a href={listUrl(ctx, { category: category.slug })}>همهٔ {category.name}<Icon name="chevron" size={16} /></a></div>
      <Dishes ctx={ctx} items={items} />
    </section>
  ))}</>;
};

const Promises: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.promises} data-structure="dotted-notes" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <ul>{rows.map((row, i) => <li key={i}><strong>{row.label}</strong>{row.value && <span>{row.value}</span>}</li>)}</ul>
    </section>
  );
};

/* ---------- listing and product ---------- */

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="cloth-catalog" aria-label="فهرست کالاها">
      <Cloth>
        <div className={s.sorting}><p>{formatNumberFa(result.total)} کالا، قیمت‌ها به تومان</p><Sort ctx={ctx} result={result} /></div>
        {result.items.length
          ? <Lines ctx={ctx} items={result.items} grouped={!result.sort && !result.q} wide />
          : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. دستهٔ دیگری را ببینید یا بازهٔ قیمت را بازتر کنید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
        <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
      </Cloth>
    </section>
  );
};

/** Title, search and chapters of the list; it stands before the filters, so it is not part of the grid section. */
function ListHead({ ctx }: { ctx: RenderContext }) {
  const { q, category } = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  return (
    <div className={s.listHead}>
      <h1>{q ? `جستجو: «${q}»` : category?.name ?? (grid?.type === "productGrid" ? grid.props.title : ctx.page.title)}</h1>
      <SearchForm ctx={ctx} />
    </div>
  );
}

const Tabs: SectionComponent<"categoryFilter"> = ({ ctx }) => {
  if (!ctx.data.categories.length) return null;
  const { category, q, sort } = ctx.query;
  return (
    <nav className={s.tabs} aria-label="فیلتر دسته‌ها" data-catalog-filter="">
      <a href={listUrl(ctx, { q, sort })} aria-current={!category ? "true" : undefined}>همه</a>
      {ctx.data.categories.map((c) => <a key={c.id} href={listUrl(ctx, { category: c.slug, q, sort })} aria-current={category === c.slug ? "true" : undefined}>{c.name}</a>)}
    </nav>
  );
};

/** From light to dark; the beans of this product are the ringed ones. */
function RoastScale({ product }: { product: StorefrontProduct }) {
  const roast = roastOf(product);
  if (!roast) return null;
  return (
    <div className={s.scale} role="img" aria-label={`درجهٔ رست: ${roast.text}`}>
      <span>روشن</span>{[1, 2, 3, 4, 5].map((level) => <i key={level} data-level={level} data-on={level === roast.level || undefined} />)}<span>تیره</span>
    </div>
  );
}

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const related = relatedProducts(ctx, p, 4);
  // the recipes the shop wrote for its home page also help beside a coffee
  const recipes = roastOf(p) && ctx.data.pages.flatMap((page) => page.sections).find((item) => item.type === "sofreh.guide");
  return (
    <>
      <ProductPath ctx={ctx} product={p} />
      <article className={s.detail} data-structure="one-dish" aria-labelledby={section.id}>
        <Cloth>
          <div className={s.plate}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
          <div className={s.order}>
            <h1 id={section.id}>{p.name}</h1>
            <RoastScale product={p} />
            {p.description && <p className={s.about}>{p.description}</p>}
            <p className={s.price}><Stock product={p} /><Leader /><span><Price product={p} /></span></p>
            {!inStock(p) && <p>این کالا فعلاً ناموجود است.</p>}
            <div className={s.buy}><OrderLinks ctx={ctx} product={p} /></div>
            <Variants product={p} />
            {p.specs.length > 0 && <section aria-labelledby="facts-heading"><h2 id="facts-heading">مشخصات</h2><dl className={s.rows}>{p.specs.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></section>}
          </div>
        </Cloth>
      </article>
      {recipes && <Recipes section={recipes as Block["section"]} id="product-recipes" />}
      {related.length > 0 && <section aria-labelledby="related-heading"><div className={s.head}><h2 id="related-heading">کنارش بگذارید</h2></div><Dishes ctx={ctx} items={related} /></section>}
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
  return <section className={s.text}><Title>{section.props.title}</Title><p>{section.props.body}</p><Address ctx={ctx} /><Reach ctx={ctx} full /></section>;
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-structure="plain-question"><h2>{section.props.title}</h2><a className={s.button} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a></section>
);

export const sofrehTemplateV6: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor,
  Layout: ({ ctx, children }) => <Layout ctx={ctx}>{ctx.page.type === "PRODUCTS" && <ListHead ctx={ctx} />}{children}</Layout>,
  sections: {
    hero: Band, featuredProducts: Featured, productGrid: Listing, productDetail: Detail, categoryFilter: Tabs,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "sofreh.categories": Chapters, "sofreh.discovery": Chapters, "sofreh.promos": Promos, "sofreh.categoryRows": CategoryRows, "sofreh.highlights": Promises,
    "sofreh.shelf": Shelf, "sofreh.campaign": Campaign, "sofreh.spotlight": StarterSet, "sofreh.menu": PriceList, "sofreh.hours": Hours,
    "sofreh.guide": ({ section }) => <Recipes section={section} id={`${section.id}-heading`} />,
  },
};

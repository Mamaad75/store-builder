import { formatNumberFa } from "@store-builder/shared/lib/money";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { buildContactLinks } from "@store-builder/shared/templates/engine/links";
import { featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts, sectionImage } from "@store-builder/shared/templates/engine/listing";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { golkhanehGlassTheme as definition } from "@store-builder/shared/templates/kit/themes";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import BuyBox from "../commerce/BuyBox";
import ShopNav from "../commerce/ShopNav";
import DropdownCloser from "../common/DropdownCloser";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import { navItems } from "../engine/theme-vars";
import { ActionArt } from "../kit/ActionArt";
import { CONTACT_ICON, Icon } from "../kit/icons";
import { Art, Brand, frame, frameProps, MissingHeading, Pager, Price, productHref, ProductPath, Skip, Sort, Stock, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import s from "./glass.module.css";
import { cardTexts, occasionOf } from "./card-texts";

/**
 * Golkhaneh v5 (2026-12): the front of a glasshouse, shopped by occasion. The one bold element is the WINDOW: a tall arch with glazing
 * bars whose flowers slide behind the glass (scroll snapping, no script). The categories of the shop are its occasions, and every flower
 * can carry a card whose words follow the chosen occasion (radio buttons and CSS).
 */

type Block = Parameters<ExtraSectionComponent>[0];

const inStock = (p: StorefrontProduct) => p.stockQuantity > 0;
const findCategory = (ctx: RenderContext, value: unknown) =>
  value ? ctx.data.categories.find((c) => c.slug === value || c.name === value) : undefined;
const pairs = (value: unknown, max: number) => String(value ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title).slice(0, max);
const contacts = (ctx: RenderContext) => buildContactLinks(ctx.data.store.contact, ctx.data.store.social);
const homeSection = (ctx: RenderContext, type: string) => ctx.data.pages.find((page) => page.type === "HOME")?.sections.find((section) => section.type === type) as Block["section"] | undefined;

/* ---------- the arch cards ---------- */

function Arches({ ctx, items, heading: Title = "h3", look }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3"; look?: "path" | "row" }) {
  return (
    <ul className={s.arches} data-look={look} data-structure={look === "row" ? "arch-row" : "arch-pairs"}>
      {items.map((p) => (
        <li key={p.id}>
          <article data-available={inStock(p)}>
            <figure className={s.arch}><Art ctx={ctx} product={p} /></figure>
            <div className={s.name}><Title><a href={productHref(ctx, p)}>{p.name}</a></Title><p><Price product={p} /></p></div>
            <p className={s.facts}>{!inStock(p) ? <span>ناموجود</span> : p.specs[0] && <span>{p.specs[0].label}: {p.specs[0].value}</span>}{p.deal && <b title={p.deal.title}>شگفت‌انگیز</b>}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}

const SectionHead = ({ id, title, href, more }: { id: string; title: string; href?: string; more?: string }) => (
  <div className={s.head}><h2 id={id}>{title}</h2>{href && <a href={href}>{more}<Icon name="chevron" size={16} /></a>}</div>
);

/* ---------- chrome ---------- */

/** The promise a flower shop is judged by stands above everything, on every page, whole: title, then the hour. */
function DeliveryBar({ ctx }: { ctx: RenderContext }) {
  const notice = homeSection(ctx, "golkhaneh.delivery");
  if (!notice) return null;
  const { title, badge } = notice.props;
  return <p className={s.bar}><Icon name="clock" size={18} /><strong>{String(title)}</strong>{Boolean(badge) && <span>{String(badge)}</span>}</p>;
}

function Search({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <details className={s.search} data-dropdown="">
      <summary aria-label="جستجو"><Icon name="search" size={22} /></summary>
      <form role="search" action={target.action} method="get">
        {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="نام گل یا گیاه" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
        <button>جستجو</button>
      </form>
    </details>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store, categories } = ctx.data;
  const pages = navItems(ctx).map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>);
  const ways = ctx.page.sections.some((section) => section.type === "contactInfo") ? [] : contacts(ctx);
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root}`} data-page={ctx.page.type} data-storefront-layout="golkhaneh-glass">
      <Skip />
      <DropdownCloser />
      <header className={s.header} data-structure="deadline-bar">
        <DeliveryBar ctx={ctx} />
        <div>
          <Brand ctx={ctx} />
          <nav className={s.pages} aria-label="منوی اصلی"><ul>{pages}</ul></nav>
          <div className={s.tools}>
            <Search ctx={ctx} />
            <ShopNav ctx={ctx} />
            <details className={s.menu} data-dropdown=""><summary><Icon name="menu" size={22} />منو</summary><nav aria-label="منوی فروشگاه"><ul>{pages}</ul></nav></details>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={s.main}><MissingHeading ctx={ctx} />{children}</main>
      <footer className={s.footer} data-structure="garden-footer">
        <div className={s.sign}><Icon name="leaf" size={40} /><p>{store.name}</p>{store.description && <p>{store.description}</p>}</div>
        <div className={s.beds}>
          {categories.length > 0 && <nav aria-labelledby="foot-occasions"><h2 id="foot-occasions">گل برای</h2><ul>{categories.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}</a></li>)}</ul></nav>}
          <nav aria-labelledby="foot-pages"><h2 id="foot-pages">فروشگاه</h2><ul>{pages}</ul></nav>
          {ways.length > 0 && <section aria-labelledby="foot-ways"><h2 id="foot-ways">راه‌های تماس</h2><Ways links={ways} /></section>}
          <EnamadSeal enamad={store.enamad} />
        </div>
      </footer>
    </div>
  );
}

const Ways = ({ links }: { links: ReturnType<typeof contacts> }) => (
  <ul className={s.ways}>{links.map((link) => {
    const inner = <><Icon name={CONTACT_ICON[link.kind]} size={20} /><span className={s.sr}>{link.label} </span><bdi>{link.value}</bdi></>;
    return <li key={link.kind}>{link.href ? <a href={link.href}>{inner}</a> : <span>{inner}</span>}</li>;
  })}</ul>
);

/* ---------- home ---------- */

/** The fanlight: glazing bars over plain glass, above the photo, so no bar crosses a flower. */
const Bars = () => (
  <svg className={s.bars} viewBox="0 0 200 100" aria-hidden="true" preserveAspectRatio="none">
    <path d="M100 100V0M100 100 29.3 29.3M100 100 170.7 29.3M58 100a42 42 0 0 1 84 0" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
  </svg>
);

const Hero: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  const cover = imageId && sectionImage(ctx, imageId) ? imageId : null;
  // one flower in stock of every occasion; a shop without categories shows its first flowers
  const ready = ctx.data.products.filter((p) => p.image && inStock(p));
  const picks = (ctx.data.categories.length ? ctx.data.categories.flatMap((c) => ready.find((p) => p.categoryId === c.id) ?? []) : ready).slice(0, 4);
  const names = new Map(ctx.data.categories.map((c) => [c.id, c.name]));
  const id = (i: number) => `${section.id}-pane-${i}`;
  const panes = [...(cover ? [null] : []), ...picks];
  return (
    <section className={s.hero} data-structure="glasshouse-window" aria-labelledby={`${section.id}-heading`}>
      <div className={s.words}>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {buttonText && <a className={s.button} href={ctx.href(buttonLink)}>{buttonText}</a>}
      </div>
      <div className={s.window}>
        <Bars />
        <div className={s.panes} tabIndex={panes.length > 1 ? 0 : undefined} role="region" aria-label="گل‌های پشت شیشه">
          {panes.map((p, i) => (
            <figure key={i} id={id(i)}>
              {p ? <Art ctx={ctx} product={p} priority={i === 0} /> : <Art ctx={ctx} imageId={cover} priority />}
              {p && <figcaption><a href={productHref(ctx, p)}>{p.name}</a><Price product={p} /></figcaption>}
            </figure>
          ))}
          {panes.length === 0 && <figure><Art ctx={ctx} /></figure>}
        </div>
      </div>
      {panes.length > 1 && (
        <ul className={s.index} aria-label="رفتن به گل">
          {panes.map((p, i) => <li key={i}><a href={`#${id(i)}`}>{p ? <><small>{names.get(p.categoryId ?? "")}</small>{p.name}</> : ctx.data.store.name}</a></li>)}
        </ul>
      )}
    </section>
  );
};

/** «برای چه مناسبتی؟»: the occasions, edge to edge, each with a flower that suits it. */
const Occasions: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.categories.slice(0, Number(section.props.limit) || 8);
  if (!items.length) return null;
  const title = String(section.props.title || "برای چه مناسبتی؟");
  // the last flower of an occasion, so the tile does not repeat the one in the window
  const flower = (id: string) => ctx.data.products.findLast((p) => p.categoryId === id && p.image);
  return (
    <section className={s.occasions} data-structure="occasion-wall" aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}>{title}</h2>
      <ul>{items.map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}><Art ctx={ctx} product={flower(c.id)} /><strong>{c.name}</strong></a></li>)}</ul>
    </section>
  );
};

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <SectionHead id={`${section.id}-heading`} title={section.props.title} href={ctx.href("/products")} more={`همهٔ ${formatNumberFa(ctx.data.products.length)} کالا`} />
      <Arches ctx={ctx} items={items} look="path" />
    </section>
  );
};

/** The hour in "تا ساعت ۱۸" as clock hands; null when the text names none. */
function hourOf(text: string): number | null {
  const digits = text.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).match(/\d{1,2}/)?.[0];
  const hour = digits === undefined ? NaN : Number(digits);
  return hour >= 0 && hour <= 24 ? hour : null;
}

const Delivery: ExtraSectionComponent = ({ section }) => {
  const { title, body, badge } = section.props;
  const hour = hourOf(String(badge || body || ""));
  return (
    <section className={s.delivery} data-structure="deadline-clock" aria-labelledby={`${section.id}-heading`}>
      {hour === null ? <Icon name="clock" size={96} /> : (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="2.5" />
          {Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 ? "M50 8v4" : "M50 8v8"} stroke="currentColor" strokeWidth="2" transform={`rotate(${i * 30} 50 50)`} />)}
          <path d="M50 50V29" stroke="currentColor" strokeWidth="5" strokeLinecap="round" transform={`rotate(${(hour % 12) * 30} 50 50)`} />
          <path d="M50 50V19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      <div><h2 id={`${section.id}-heading`}>{String(title)}</h2>{Boolean(body) && <p>{String(body)}</p>}</div>
    </section>
  );
};

/** Cards already written, one per occasion: what the product page offers, shown before the shopper gets there. */
const Cards: ExtraSectionComponent = ({ section, ctx }) => {
  const texts = cardTexts(ctx.data.categories.map((c) => c.name)).slice(0, Number(section.props.limit) || 3);
  return (
    <section className={s.cards} data-structure="written-cards" aria-labelledby={`${section.id}-heading`}>
      <div><h2 id={`${section.id}-heading`}>{String(section.props.title)}</h2>{Boolean(section.props.body) && <p>{String(section.props.body)}</p>}</div>
      <ul>{texts.map((card) => <li key={card.name}><h3>{card.name}</h3><p>{card.text}</p></li>)}</ul>
    </section>
  );
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = findCategory(ctx, category);
  const id = typeof imageId === "string" ? imageId : null;
  return (
    <section className={s.campaign} data-structure="table-flower" aria-labelledby={`${section.id}-heading`}>
      <figure><Art ctx={ctx} imageId={id} product={id ? undefined : ctx.data.products.find((p) => p.image && (!pick || p.categoryId === pick.id))} /></figure>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.button} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}</a>}
      </div>
    </section>
  );
};

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const category = findCategory(ctx, section.props.category);
  if (section.props.category && !category) return null;
  const only = section.props.availability === 1;
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (!only || inStock(p))).slice(0, Number(section.props.limit) || 6);
  if (!items.length) return null;
  return (
    <section aria-labelledby={`${section.id}-heading`}>
      <SectionHead id={`${section.id}-heading`} title={String(section.props.title)} href={listUrl(ctx, { category: category?.slug, available: only || undefined })} more="دیدن همه" />
      <Arches ctx={ctx} items={items} look="row" />
    </section>
  );
};

const CategoryRows: ExtraSectionComponent = ({ section, ctx }) => {
  const groups = ctx.data.categories.map((category) => ({ category, items: productsInCategory(ctx, category.id, Number(section.props.limit) || 8) }))
    .filter(({ items }) => items.length > 0).slice(0, Number(section.props.categories) || 3);
  if (!groups.length) return null;
  return <>{groups.map(({ category, items }) => (
    <section key={category.id} aria-labelledby={`${section.id}-${category.id}`}>
      <SectionHead id={`${section.id}-${category.id}`} title={category.name} href={listUrl(ctx, { category: category.slug })} more={`همهٔ ${category.name}`} />
      <Arches ctx={ctx} items={items} look="row" />
    </section>
  ))}</>;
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

const Promises: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? "")).slice(0, 6);
  if (!rows.length) return null;
  return (
    <section className={s.promises} data-structure="leaf-notes" aria-label={String(section.props.title || "خدمات فروشگاه")}>
      <ul>{rows.map((row, i) => <li key={i}><Icon name="leaf" size={22} /><strong>{row.label}</strong>{row.value && <span>{row.value}</span>}</li>)}</ul>
    </section>
  );
};

function Care({ section, id }: { section: Block["section"]; id: string }) {
  const rows = pairs(section.props.items, 8).filter(([, body]) => body);
  if (!rows.length) return null;
  return (
    <section className={s.care} data-structure="care-notes" aria-labelledby={id}>
      <h2 id={id}>{String(section.props.title)}</h2>
      <dl>{rows.map(([title, body], i) => <div key={i}><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
    </section>
  );
}

/* ---------- listing and product ---------- */

function ListHead({ ctx }: { ctx: RenderContext }) {
  const { q, category } = listProducts(ctx);
  const grid = ctx.page.sections.find((section) => section.type === "productGrid");
  const title = grid?.type === "productGrid" ? grid.props.title : ctx.page.title;
  return <h1 className={s.listTitle}>{q ? `جستجو: «${q}»` : category ? <><small>گل برای</small> {category.name}</> : title}</h1>;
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

const Listing: SectionComponent<"productGrid"> = ({ ctx }) => {
  const result = listProducts(ctx);
  const narrowed = Boolean(result.q || result.category || result.available || result.min !== undefined || result.max !== undefined);
  return (
    <section className={s.listing} data-structure="arch-catalog" aria-label="فهرست کالاها">
      <div className={s.sorting}><p>{formatNumberFa(result.total)} کالا</p><Sort ctx={ctx} result={result} /></div>
      {result.items.length
        ? <Arches ctx={ctx} items={result.items} heading="h2" />
        : <p className={s.empty}>{narrowed ? "کالایی با این انتخاب‌ها پیدا نشد. مناسبت دیگری را ببینید یا بازهٔ قیمت را بازتر کنید." : "هنوز کالایی در این فروشگاه نیست."}</p>}
      <div className={s.pager}><Pager ctx={ctx} result={result} /></div>
    </section>
  );
};

/**
 * The card that goes with the flower. Choosing an occasion (radio buttons, no script) changes the words; the WhatsApp order carries them,
 * and on a shop with a cart they go into the order's own note field.
 */
function MessageCard({ ctx, product }: { ctx: RenderContext; product: StorefrontProduct }) {
  const names = ctx.data.categories.map((c) => c.name);
  const own = names[ctx.data.categories.findIndex((c) => c.id === product.categoryId)];
  const texts = cardTexts(names);
  const start = Math.max(0, texts.findIndex((card) => card === (own && occasionOf(own))));
  const whatsapp = contacts(ctx).find((link) => link.kind === "whatsapp")?.href;
  return (
    <fieldset className={s.message} data-structure="message-card">
      <legend>کارت پیام برای چه مناسبتی؟</legend>
      <div>
        {texts.map((card, i) => {
          const id = `card-${i}`;
          return [
            <input key={id} id={id} type="radio" name="card-occasion" defaultChecked={i === start} />,
            <label key={`${id}-label`} htmlFor={id}>{card.name}</label>,
            <div key={`${id}-text`} className={s.paper}>
              <p>{card.text}</p>
              {whatsapp && <a href={`${whatsapp}?text=${encodeURIComponent(`سلام، برای سفارش «${product.name}» پیام می‌دهم.\nمتن کارت (${card.name}): ${card.text}`)}`}><Icon name="chat" size={20} />سفارش در واتساپ با این متن</a>}
            </div>,
          ];
        })}
      </div>
      <p>{ctx.commerce ? "متن را در «یادداشت برای فروشگاه» هنگام پرداخت بنویسید؛ می‌توانید هر طور خواستید عوضش کنید." : whatsapp ? "متن در واتساپ باز می‌شود و پیش از فرستادن می‌توانید عوضش کنید." : "متن دلخواه را هنگام سفارش به فروشگاه بگویید."}</p>
    </fieldset>
  );
}

const Detail: SectionComponent<"productDetail"> = ({ ctx, section }) => {
  const p = ctx.product;
  if (!p) return null;
  const related = relatedProducts(ctx, p, 4);
  const care = homeSection(ctx, "golkhaneh.guide");
  const phone = contacts(ctx).find((link) => link.kind === "phone");
  return (
    <>
      <ProductPath ctx={ctx} product={p} />
      <article className={s.detail} data-structure="gift-table" aria-labelledby={section.id}>
        <div className={s.stand}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} />}</div>
        <div className={s.order}>
          <h1 id={section.id}>{p.name}</h1>
          <p className={s.price}><Price product={p} /><Stock product={p} /></p>
          {p.description && <p className={s.about}>{p.description}</p>}
          {p.specs.length > 0 && <dl className={s.specs}>{p.specs.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>}
          <Variants product={p} />
          {inStock(p) ? <><div className={s.buy}><BuyBox ctx={ctx} product={p} />{phone && <a href={phone.href}><Icon name="phone" size={20} />تماس برای سفارش</a>}</div><MessageCard ctx={ctx} product={p} /></> : <p>این گل فعلاً ناموجود است.</p>}
        </div>
      </article>
      {care && <Care section={care} id="product-care" />}
      {related.length > 0 && <section aria-labelledby="related-heading"><SectionHead id="related-heading" title="گل‌های نزدیک به این" /><Arches ctx={ctx} items={related} look="row" /></section>}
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
  const links = contacts(ctx);
  return <section className={s.text}><Title>{section.props.title}</Title><p>{section.props.body}</p>{links.length > 0 && <Ways links={links} />}</section>;
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section className={s.call} data-structure="evening-bouquet">
    <div><h2>{section.props.title}</h2><a className={s.button} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}</a></div>
    <ActionArt ctx={ctx} />
  </section>
);

export const golkhanehTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor,
  Layout: ({ ctx, children }) => <Layout ctx={ctx}>{ctx.page.type === "PRODUCTS" && <ListHead ctx={ctx} />}{children}</Layout>,
  sections: {
    hero: Hero, featuredProducts: Featured, productGrid: Listing, productDetail: Detail, categoryFilter: Tabs,
    richText: Text, imageText: Story, contactInfo: Contact, callToAction: Call,
  },
  extraSections: {
    "golkhaneh.categories": Occasions, "golkhaneh.discovery": Occasions, "golkhaneh.promos": Promos, "golkhaneh.categoryRows": CategoryRows,
    "golkhaneh.highlights": Promises, "golkhaneh.delivery": Delivery, "golkhaneh.shelf": Shelf, "golkhaneh.campaign": Campaign, "golkhaneh.spotlight": Cards,
    "golkhaneh.guide": ({ section }) => <Care section={section} id={`${section.id}-heading`} />,
  },
};

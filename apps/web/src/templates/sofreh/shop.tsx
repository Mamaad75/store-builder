import { ActionArt } from "../kit/ActionArt";
import { Collection, StoryPage, SupportPage, Compare } from "../Showroom";
import stage from "../showroom.module.css";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import { featuredProducts, formTarget, listProducts, listUrl, productsInCategory, relatedProducts } from "@store-builder/shared/templates/engine/listing";
import { parseLabelLines } from "@store-builder/shared/templates/engine/lines";
import { SEARCH_MAX } from "@store-builder/shared/templates/engine/route";
import { sofrehShopTheme as definition } from "@store-builder/shared/templates/kit/themes";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import { navItems } from "../engine/theme-vars";
import { Art, Brand, Contacts, Empty, Filter, frame, frameProps, MissingHeading, OrderLinks, Pager, Price, productHref, Skip, Sort, Specs, Stock, Variants } from "../kit/primitives";
import { storyImage } from "../kit/story-image";
import { Icon } from "../kit/icons";
import type { ExtraSectionComponent, LayoutProps, RenderContext, SectionComponent, TemplateModule } from "../types";
import ShopNav from "../commerce/ShopNav";
import EnamadSeal from "../common/EnamadSeal";
import { ProductGallery } from "../common/ProductGallery";
import AutoTrack from "../common/AutoTrack";
import DropdownCloser from "../common/DropdownCloser";
import s from "./shop.module.css";

/**
 * Sofreh v5 (2026-12): an ONLINE COFFEE SHOP (beans, machines, grinders, brewing tools). Original design: cream paper and espresso
 * browns, a wide search in the header with the store's categories under it, category tiles, product cards that read the product's
 * own specs for flavour notes and roast level, a product page with a purchase panel, and a dark footer. Same section types as v4.
 */

type Block = Parameters<ExtraSectionComponent>[0];

/** Flavour notes: the spec whose label mentions taste ("طعم" / "نت"), split into chips. */
function notesOf(p: StorefrontProduct): string[] {
  const spec = p.specs.find((item) => /طعم|نت/.test(item.label));
  return spec ? spec.value.split(/[،,؛]/).map((v) => v.trim()).filter(Boolean).slice(0, 4) : [];
}

/** Roast level 1..5 from a spec whose label mentions roast ("رست" / "برشت"); null when the product has none. */
function roastOf(p: StorefrontProduct): { level: number; text: string } | null {
  const spec = p.specs.find((item) => /رست|برشت/.test(item.label));
  if (!spec) return null;
  const v = spec.value;
  const level = /روشن تا متوسط/.test(v) ? 2 : /متوسط تا تیره/.test(v) ? 4 : /روشن/.test(v) ? 1 : /تیره|دارک/.test(v) ? 5 : /متوسط/.test(v) ? 3 : 0;
  return level ? { level, text: v } : null;
}

function Roast({ product }: { product: StorefrontProduct }) {
  const roast = roastOf(product);
  if (!roast) return null;
  return (
    <p className={s.roast}>
      <span className={s.dots} role="img" aria-label={`درجهٔ رست: ${roast.text}`}>
        {[1, 2, 3, 4, 5].map((i) => <i key={i} data-on={i <= roast.level} />)}
      </span>
      <span>رست {roast.text}</span>
    </p>
  );
}

function Notes({ product }: { product: StorefrontProduct }) {
  const notes = notesOf(product);
  return notes.length ? <ul className={s.notes} aria-label="نت‌های طعم">{notes.map((n) => <li key={n}>{n}</li>)}</ul> : null;
}

function categoryName(ctx: RenderContext, p: StorefrontProduct) {
  return ctx.data.categories.find((c) => c.id === p.categoryId)?.name ?? null;
}

function PackSize({ product }: { product: StorefrontProduct }) {
  const size = product.specs.find(spec => /^(وزن|وزن خالص|وزن بسته|حجم|تعداد در بسته)$/.test(spec.label.trim()));
  return size ? <span className={s.pack}><Icon name="bag" size={16} />{size.label} · {size.value}</span> : null;
}

function Card({ ctx, product, heading: Title = "h3" }: { ctx: RenderContext; product: StorefrontProduct; heading?: "h2" | "h3" }) {
  const category = categoryName(ctx, product);
  const sold = product.stockQuantity <= 0;
  return (
    <article className={s.card} data-available={!sold}>
      <a className={s.cardArt} href={productHref(ctx, product)} tabIndex={-1} aria-hidden="true">
        <Art ctx={ctx} product={product} />
        {category && <span className={s.badge}>{category}</span>}
        {sold && <span className={`${s.badge} ${s.soldBadge}`}>ناموجود</span>}
      </a>
      <div className={s.cardBody}>
        <Title><a href={productHref(ctx, product)}>{product.name}</a></Title>
        <PackSize product={product} />
        <Notes product={product} />
        <Roast product={product} />
        {!notesOf(product).length && !roastOf(product) && <Specs product={product} />}
        <div className={s.cardFoot}>
          <span className={s.price}><Price product={product} /></span>
          <a className={s.cardAction} href={productHref(ctx, product)}>{sold ? "مشاهده" : product.variants.length ? "انتخاب و خرید" : "خرید"}</a>
        </div>
      </div>
    </article>
  );
}

function Grid({ ctx, items, heading }: { ctx: RenderContext; items: StorefrontProduct[]; heading?: "h2" | "h3" }) {
  return <ul className={s.grid} data-food-grid="">{items.map((p) => <li key={p.id}><Card ctx={ctx} product={p} heading={heading} /></li>)}</ul>;
}

function Head({ id, eyebrow, title, more }: { id: string; eyebrow?: string; title: string; more?: { href: string; text: string } }) {
  return (
    <div className={s.head}>
      <div>{eyebrow && <span className={s.eyebrow}>{eyebrow}</span>}<h2 id={id}>{title}</h2></div>
      {more && <a href={more.href}>{more.text}<Icon name="chevron" size={16} /></a>}
    </div>
  );
}

function ShopSearch({ ctx }: { ctx: RenderContext }) {
  const target = formTarget(ctx, "/products");
  return (
    <form role="search" action={target.action} className={s.search}>
      {target.hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <Icon name="search" size={19} />
      <input name="q" type="search" aria-label="جستجو در محصولات" placeholder="جستجو در محصولات فروشگاه…" maxLength={SEARCH_MAX} defaultValue={ctx.query.q} />
      <button>جستجو</button>
    </form>
  );
}

/** The categories with their product counts (the dropdown and the mobile menu). */
function CategoryLinks({ ctx, className }: { ctx: RenderContext; className?: string }) {
  return (
    <ul className={className}>
      <li><a href={ctx.href("/products")} aria-current={ctx.page.type === "PRODUCTS" && !ctx.query.category ? "page" : undefined}><Icon name="grid" size={16} />همهٔ محصولات<small>{formatNumberFa(ctx.data.products.length)}</small></a></li>
      {ctx.data.categories.map((c) => (
        <li key={c.id}><a href={listUrl(ctx, { category: c.slug })} aria-current={ctx.query.category === c.slug ? "page" : undefined}>{c.name}<small>{formatNumberFa(ctx.data.products.filter((p) => p.categoryId === c.id).length)}</small></a></li>
      ))}
    </ul>
  );
}

function Layout({ ctx, children }: LayoutProps) {
  const { store } = ctx.data;
  const pages = navItems(ctx);
  const home = pages.find((p) => p.type === "HOME");
  const rest = pages.filter((p) => p.type !== "HOME" && p.type !== "PRODUCTS");
  const shopping = ctx.page.type === "PRODUCTS" || ctx.page.type === "PRODUCT_DETAIL";
  return (
    <div {...frameProps(ctx)} className={`${frame} ${s.root} ${stage.stage}`} data-landing-theme="sofreh" data-page={ctx.page.type} data-storefront-layout="sofreh-shop">
      <Skip />
      <DropdownCloser />
      <header className={s.header}>
        <div className={s.bar}>
          {/* phones: the whole menu behind one button */}
          <details className={s.mobileMenu} data-dropdown="">
            <summary aria-label="دسته‌ها و صفحات"><Icon name="menu" size={22} /></summary>
            <nav className={s.drawer} aria-label="صفحات فروشگاه">
              <ul className={s.drawerPages}>
                {home && <li><a href={ctx.href(home.path)} aria-current={home.current ? "page" : undefined}><Icon name="home" size={18} />{home.title}</a></li>}
                {rest.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}
              </ul>
              <p className={s.drawerTitle}>دسته‌بندی‌ها</p>
              <CategoryLinks ctx={ctx} className={s.drawerCats} />
            </nav>
          </details>
          <Brand ctx={ctx} />
          <ShopSearch ctx={ctx} />
          <ShopNav ctx={ctx} />
        </div>
        <nav className={s.mainNav} aria-label="ناوبری اصلی">
          <ul>
            {home && <li><a href={ctx.href(home.path)} aria-current={home.current ? "page" : undefined}>{home.title}</a></li>}
            <li>
              <details className={s.dropdown} data-dropdown="">
                <summary aria-current={shopping ? "page" : undefined}><Icon name="grid" size={16} />دسته‌بندی‌ها<Icon name="chevron" size={14} /></summary>
                <div className={s.mega}>
                  <CategoryLinks ctx={ctx} className={s.megaList} />
                </div>
              </details>
            </li>
            {rest.map((p) => <li key={p.type}><a href={ctx.href(p.path)} aria-current={p.current ? "page" : undefined}>{p.title}</a></li>)}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={s.main}><MissingHeading ctx={ctx} />{children}</main>
      <footer className={s.footer}>
        <div className={s.footGrid}>
          <div className={s.footBrand}>
            <Brand ctx={ctx} />
            <p>{store.description ?? "فروشگاه آنلاین خوراکی و نوشیدنی"}</p>
          </div>
          <nav aria-label="صفحه‌های فروشگاه"><h2>فروشگاه</h2><ul>{pages.map((p) => <li key={p.type}><a href={ctx.href(p.path)}>{p.title}</a></li>)}</ul></nav>
          {ctx.data.categories.length > 0 && (
            <nav aria-label="دسته‌ها در پایین صفحه"><h2>دسته‌ها</h2><ul>{ctx.data.categories.slice(0, 8).map((c) => <li key={c.id}><a href={listUrl(ctx, { category: c.slug })}>{c.name}</a></li>)}</ul></nav>
          )}
          <div><h2>تماس</h2><Contacts ctx={ctx} /><EnamadSeal enamad={store.enamad} /></div>
        </div>
        <p className={s.copyright}>© {store.name}</p>
      </footer>
    </div>
  );
}

const Hero: SectionComponent<"hero"> = ({ ctx, section }) => {
  const { title, subtitle, buttonText, buttonLink, imageId } = section.props;
  return (
    <section className={s.hero} data-structure="roastery-hero" aria-labelledby={`${section.id}-heading`}>
      <div className={s.heroCopy}>
        <span className={s.chip}><Icon name="leaf" size={15} />{ctx.data.store.name}</span>
        <h1 id={`${section.id}-heading`}>{title}</h1>
        <p>{subtitle}</p>
        <div className={s.heroActions}>
          {buttonText && <a className={s.primary} href={ctx.href(buttonLink)}>{buttonText}<Icon name="chevron" size={17} /></a>}
          <a className={s.ghost} href={ctx.href("/products")}>همهٔ دسته‌ها</a>
        </div>
        <dl className={s.stats}>
          <div><dt>محصول</dt><dd>{formatNumberFa(ctx.data.products.length)}</dd></div>
          <div><dt>دسته</dt><dd>{formatNumberFa(ctx.data.categories.length)}</dd></div>
          <div><dt>موجود</dt><dd>{formatNumberFa(ctx.data.products.filter((p) => p.stockQuantity > 0).length)}</dd></div>
        </dl>
      </div>
      <figure className={s.heroArt}><Art ctx={ctx} imageId={imageId} priority fallbackProduct /></figure>
    </section>
  );
};

const Discovery: ExtraSectionComponent = ({ section, ctx }) => {
  const cats = ctx.data.categories.slice(0, Number(section.props.limit) || 6);
  if (!cats.length) return null;
  return (
    <section className={s.block} data-structure="category-bento" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} eyebrow="دسته‌بندی" title={String(section.props.title)} />
      <ul className={s.bento}>
        {cats.map((c, i) => {
          const items = ctx.data.products.filter((p) => p.categoryId === c.id);
          return (
            <li key={c.id} data-wide={i === 0}>
              <a href={listUrl(ctx, { category: c.slug })}>
                <span className={s.tileArt}><Art ctx={ctx} product={items.find((p) => p.image)} /></span>
                <span className={s.tileText}><strong>{c.name}</strong><span>{formatNumberFa(items.length)} کالا</span></span>
                <Icon name="chevron" size={18} />
              </a>
            </li>
          );
        })}
      </ul>
      <Collection ctx={ctx} />
    </section>
  );
};

function pickProducts({ section, ctx }: Block) {
  const category = section.props.category ? ctx.data.categories.find((c) => c.slug === section.props.category || c.name === section.props.category) : undefined;
  if (section.props.category && !category) return { items: [] as StorefrontProduct[], category };
  const items = ctx.data.products.filter((p) => (!category || p.categoryId === category.id) && (section.props.availability !== 1 || p.stockQuantity > 0));
  return { items: items.slice(0, Number(section.props.limit) || 8), category };
}

const Shelf: ExtraSectionComponent = ({ section, ctx }) => {
  const { items, category } = pickProducts({ section, ctx });
  if (!items.length) return null;
  return (
    <section className={s.block} data-structure="coffee-shelf" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} more={{ href: listUrl(ctx, { category: category?.slug, sort: section.props.availability === 1 ? "available" : undefined }), text: "مشاهدهٔ همه" }} />
      <AutoTrack className={s.track} label={String(section.props.title)}>
        {items.map((p) => <li key={p.id}><Card ctx={ctx} product={p} /></li>)}
      </AutoTrack>
    </section>
  );
};

const CategoryRows: ExtraSectionComponent = ({ section, ctx }) => {
  const max = Number(section.props.categories) || 3;
  const groups = ctx.data.categories.filter((c) => productsInCategory(ctx, c.id, 2).length > 1).slice(0, max);
  return <>{groups.map((c, i) => <Shelf key={c.id} ctx={ctx} section={{ ...section, id: `${section.id}-${i}`, props: { title: c.name, category: c.slug, limit: Number(section.props.limit) || 8, availability: 0 } }} />)}</>;
};

const Campaign: ExtraSectionComponent = ({ section, ctx }) => {
  const { title, body, category, action, imageId } = section.props;
  const pick = category ? ctx.data.categories.find((c) => c.slug === category || c.name === category) : undefined;
  const fallback = pick ? ctx.data.products.find((p) => p.categoryId === pick.id && p.image) : ctx.data.products.findLast((p) => p.image);
  return (
    <section className={s.campaign} data-structure="brew-banner" aria-labelledby={`${section.id}-heading`}>
      <div>
        <h2 id={`${section.id}-heading`}>{String(title)}</h2>
        {Boolean(body) && <p>{String(body)}</p>}
        {Boolean(action) && <a className={s.primary} href={listUrl(ctx, { category: pick?.slug })}>{String(action)}<Icon name="chevron" size={17} /></a>}
      </div>
      <figure><Art ctx={ctx} imageId={typeof imageId === "string" ? imageId : null} product={typeof imageId === "string" ? undefined : fallback} /></figure>
    </section>
  );
};

const Guide: ExtraSectionComponent = ({ section }) => {
  const items = String(section.props.items ?? "").split("\n").slice(0, 8).flatMap((line) => {
    const at = line.indexOf("|");
    return at > 0 ? [{ title: line.slice(0, at).trim(), body: line.slice(at + 1).trim() }] : [];
  }).filter((item) => item.title && item.body);
  if (!items.length) return null;
  return (
    <section className={s.block} data-structure="brew-guide" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} eyebrow="راهنما" title={String(section.props.title)} />
      <ol className={s.guide} tabIndex={0} aria-labelledby={`${section.id}-heading`}>{items.map((item, i) => <li key={i}><span aria-hidden="true">{formatNumberFa(i + 1)}</span><h3>{item.title}</h3><p>{item.body}</p></li>)}</ol>
    </section>
  );
};

const Spotlight: ExtraSectionComponent = ({ section, ctx }) => {
  const items = ctx.data.products.filter((p) => p.stockQuantity > 0).slice(0, Number(section.props.limit) || 3);
  if (!items.length) return null;
  return (
    <section className={s.block} data-structure="starter-picks" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} title={String(section.props.title)} />
      {Boolean(section.props.body) && <p className={s.lead}>{String(section.props.body)}</p>}
      <ul className={s.picks}>{items.map((p) => (
        <li key={p.id}><a href={productHref(ctx, p)}><figure><Art ctx={ctx} product={p} /></figure><span><strong>{p.name}</strong><Price product={p} /></span><Icon name="chevron" size={18} /></a></li>
      ))}</ul>
    </section>
  );
};

const Highlights: ExtraSectionComponent = ({ section }) => {
  const rows = parseLabelLines(String(section.props.items ?? ""));
  if (!rows.length) return null;
  const icons = ["leaf", "truck", "shield", "headset", "gift", "star"] as const;
  return (
    <section className={s.trust} aria-label={String(section.props.title || "مزیت‌های فروشگاه")}>
      <ul>{rows.slice(0, 6).map((r, i) => <li key={i}><span className={s.trustIcon}><Icon name={icons[i % icons.length]!} size={22} /></span><span><strong>{r.label}</strong>{r.value && <small>{r.value}</small>}</span></li>)}</ul>
    </section>
  );
};

const Promos: ExtraSectionComponent = ({ section, ctx }) => {
  const rows = String(section.props.items ?? "").split("\n").map((row) => row.split("|").map((part) => part.trim())).filter(([title]) => title);
  if (!rows.length) return null;
  return (
    <section className={s.promos} aria-label={String(section.props.title || "پیشنهادهای فروشگاه")}>
      {rows.slice(0, 4).map(([title, body, name], i) => (
        <a key={i} href={listUrl(ctx, { category: ctx.data.categories.find((c) => c.name === name)?.slug })}><strong>{title}</strong>{body && <span>{body}</span>}<Icon name="chevron" size={17} /></a>
      ))}
    </section>
  );
};

/** A list of "name: value" rows (price list, support hours). */
function RowsCard({ section, icon }: { section: Block["section"]; icon: "tag" | "clock" }) {
  const rows = parseLabelLines(String(section.props.items ?? ""));
  if (!rows.length) return null;
  return (
    <section className={s.rows} aria-labelledby={`${section.id}-heading`}>
      <h2 id={`${section.id}-heading`}><Icon name={icon} size={22} />{String(section.props.title ?? "")}</h2>
      <ul>{rows.map((r, i) => <li key={i}><span>{r.label}</span><strong>{r.value}</strong></li>)}</ul>
      {Boolean(section.props.note) && <p>{String(section.props.note)}</p>}
    </section>
  );
}

const Featured: SectionComponent<"featuredProducts"> = ({ ctx, section }) => {
  const items = featuredProducts(ctx, section.props.limit);
  return (
    <section className={s.block} data-structure="coffee-grid" aria-labelledby={`${section.id}-heading`}>
      <Head id={`${section.id}-heading`} eyebrow="منتخب" title={section.props.title} more={{ href: ctx.href("/products"), text: "همهٔ محصولات" }} />
      {items.length ? <Grid ctx={ctx} items={items} /> : <Empty />}
    </section>
  );
};

const Listing: SectionComponent<"productGrid"> = ({ ctx, section }) => {
  const result = listProducts(ctx);
  return (
    <section className={s.listing} data-structure="coffee-catalog">
      <header className={s.listHead}>
        <div><h1>{result.q ? `جستجو: «${result.q}»` : result.category?.name ?? section.props.title}</h1><p>{formatNumberFa(result.total)} کالا</p></div>
        <div className={s.sort}><Sort ctx={ctx} result={result} /></div>
      </header>
      {result.items.length ? <Grid ctx={ctx} items={result.items} heading="h2" /> : <Empty />}
      <footer><Pager ctx={ctx} result={result} /></footer>
    </section>
  );
};

const Detail: SectionComponent<"productDetail"> = ({ ctx }) => {
  const p = ctx.product;
  if (!p) return null;
  const category = ctx.data.categories.find((c) => c.id === p.categoryId);
  const related = relatedProducts(ctx, p, 4);
  return (
    <>
      <nav className={s.crumbs} aria-label="مسیر صفحه">
        <a href={ctx.href("/")}>خانه</a><span aria-hidden="true">‹</span>
        {category && <><a href={listUrl(ctx, { category: category.slug })}>{category.name}</a><span aria-hidden="true">‹</span></>}
        <span aria-current="page">{p.name}</span>
      </nav>
      <article className={s.detail} data-structure="coffee-product">
        <div className={s.gallery}>{p.image ? <ProductGallery ctx={ctx} product={p} /> : <Art ctx={ctx} product={p} alt={p.name} priority />}</div>
        <div className={s.panel}>
          <header>{category && <span className={s.eyebrow}>{category.name}</span>}<Stock product={p} /></header>
          <h1>{p.name}</h1>
          <PackSize product={p} />
          <Notes product={p} />
          <Roast product={p} />
          <div className={s.buy}>
            <p className={s.bigPrice}><Price product={p} /></p>
            <Variants product={p} />
            <OrderLinks ctx={ctx} product={p} />
          </div>
          <ul className={s.service}>
            <li><Icon name="truck" size={20} /><span>هزینه و روش ارسال پس از وارد کردن نشانی محاسبه می‌شود.</span></li>
            <li><Icon name="shield" size={20} /><span>پرداخت امن و پیگیری سفارش از حساب کاربری.</span></li>
          </ul>
        </div>
      </article>
      <section className={s.about} aria-labelledby="product-about">
        <h2 id="product-about">معرفی</h2>
        <p>{p.description}</p>
        {p.specs.length > 0 && <Specs product={p} full />}
      </section>
      <Compare ctx={ctx} />
      {related.length > 0 && (
        <section className={s.block} aria-labelledby="product-related">
          <Head id="product-related" title="محصولات مشابه" />
          <Grid ctx={ctx} items={related} />
        </section>
      )}
    </>
  );
};

const About: SectionComponent<"richText"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "ABOUT" && ctx.page.sections.find((x) => x.type === "richText")?.id === section.id ? "h1" : "h2";
  return <section className={s.prose}><Title>{section.props.title}</Title><p>{section.props.body}</p></section>;
};

const Story: SectionComponent<"imageText"> = ({ ctx, section }) => {
  const image = storyImage({ ctx, section });
  return (
    <section data-home-block="story" className={s.story}>
      <div><span className={s.eyebrow}>داستان ما</span><h2>{section.props.title}</h2><p>{section.props.body}</p></div>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.url} srcSet={image.srcSet} sizes={image.sizes} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />
      )}
    </section>
  );
};

const Contact: SectionComponent<"contactInfo"> = ({ ctx, section }) => {
  const Title = ctx.page.type === "CONTACT" ? "h1" : "h2";
  return <section className={s.prose}><Title>{section.props.title}</Title><p>{section.props.body}</p><Contacts ctx={ctx} /></section>;
};

const Call: SectionComponent<"callToAction"> = ({ ctx, section }) => (
  <section data-home-block="action" className={s.call}>
    <ActionArt ctx={ctx} />
    <h2>{section.props.title}</h2>
    <a className={s.primary} href={ctx.href(section.props.buttonLink)}>{section.props.buttonText}<Icon name="chevron" size={17} /></a>
  </section>
);

export const sofrehTemplateV5: TemplateModule = {
  definition, key: definition.key, version: definition.version, name: definition.meta.name, editor: definition.editor, Layout,
  sections: {
    hero: Hero, productGrid: Listing, productDetail: Detail, featuredProducts: Featured,
    categoryFilter: ({ ctx }) => <div className={s.filters}><Filter ctx={ctx} /></div>,
    richText: props => props.ctx.page.type === "ABOUT" ? <StoryPage {...props} /> : <About {...props} />, imageText: Story, contactInfo: props => props.ctx.page.type === "CONTACT" ? <SupportPage {...props} /> : <Contact {...props} />, callToAction: Call,
  },
  extraSections: {
    "sofreh.categories": Discovery, "sofreh.discovery": Discovery, "sofreh.promos": Promos, "sofreh.highlights": Highlights,
    "sofreh.categoryRows": CategoryRows, "sofreh.shelf": Shelf, "sofreh.campaign": Campaign, "sofreh.guide": Guide, "sofreh.spotlight": Spotlight,
    "sofreh.menu": ({ section }) => <RowsCard section={section} icon="tag" />,
    "sofreh.hours": ({ section }) => <RowsCard section={section} icon="clock" />,
  },
};

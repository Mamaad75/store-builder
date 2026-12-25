import { z } from "zod";
import { pageDefinitionSchema, type PageDefinition } from "./section-parse.js";
import { templateSettingsSchema, type TemplateSettingsInput } from "./sections.js";
import { KIT_THEMES, KIT_THEMES_V4, KIT_THEMES_V5 } from "./kit/themes.js";
import { LANDING_KEYS, landingCopy, type LandingKey } from "./landing-content.js";

export interface TemplateDefinition {
  key: "appliances" | "coffee" | "fashion" | "general" | "bazaar" | "circuit" | "sormeh" | "dookht" | "arcade" | "sofreh" | "golkhaneh" | "khaneh";
  name: string;
  version: number;
  settings: TemplateSettingsInput;
  pages: PageDefinition[];
}

const emptyContact = { phone: "", email: "", address: "" };
const emptySocial = { instagram: "", telegram: "", whatsapp: "" };

/** Standard five pages; content differs per template. */
function pages(o: {
  heroTitle: string;
  heroSubtitle: string;
  cta: string;
  aboutTitle: string;
  aboutBody: string;
}): PageDefinition[] {
  return [
    {
      type: "HOME", title: "خانه", slug: "home",
      sections: [
        { id: "home-hero", type: "hero", props: { title: o.heroTitle, subtitle: o.heroSubtitle, buttonText: o.cta, buttonLink: "/products", imageId: null } },
        { id: "home-featured", type: "featuredProducts", props: { title: "محصولات ویژه", limit: 4 } },
        { id: "home-about", type: "imageText", props: { title: o.aboutTitle, body: o.aboutBody, imageId: null } },
        { id: "home-cta", type: "callToAction", props: { title: "برای سفارش با ما در تماس باشید", buttonText: "تماس با ما", buttonLink: "/contact" } },
      ],
    },
    {
      type: "PRODUCTS", title: "محصولات", slug: "products",
      sections: [
        { id: "products-filter", type: "categoryFilter", props: {} },
        { id: "products-grid", type: "productGrid", props: { title: "همه محصولات" } },
      ],
    },
    { type: "PRODUCT_DETAIL", title: "جزئیات محصول", slug: "product", sections: [{ id: "detail-main", type: "productDetail", props: {} }] },
    {
      type: "ABOUT", title: "درباره ما", slug: "about",
      sections: [
        { id: "about-text", type: "richText", props: { title: o.aboutTitle, body: o.aboutBody } },
      ],
    },
    {
      type: "CONTACT", title: "تماس با ما", slug: "contact",
      sections: [{ id: "contact-info", type: "contactInfo", props: { title: "تماس با ما", body: "از طریق راه‌های زیر با ما در ارتباط باشید." } }],
    },
  ];
}

type Copy = Parameters<typeof pages>[0];
type KitKey = "bazaar" | "circuit" | "sormeh" | "dookht" | "arcade" | "sofreh" | "golkhaneh" | "khaneh";
type Section = PageDefinition["sections"][number];

/** A theme-specific section with the defaults its theme declares (so the seed can never drift from the definition). */
function extra(key: KitKey, name: string, id: string): Section {
  const type = `${key}.${name}`;
  const def = KIT_THEMES.find((t) => t.key === key)?.sectionDefinitions.find((d) => d.type === type);
  if (!def) throw new Error(`unknown section ${type}`);
  return { id, type, props: { ...def.defaults } } as Section;
}

/**
 * Pages of a kit theme: the standard five pages, with the theme's category tiles and highlights on the home page and its own
 * extra sections where they belong.
 */
function kitPages(key: KitKey, o: Copy, featuredTitle: string, more: { home?: Section[]; products?: Section[]; about?: Section[]; contact?: Section[] } = {}): PageDefinition[] {
  const base = pages(o);
  const [heroS, featured, about, cta] = base[0]!.sections;
  base[0]!.sections = [
    heroS!,
    extra(key, "categories", "home-categories"),
    extra(key, "promos", "home-promos"),
    { ...featured!, props: { ...featured!.props, title: featuredTitle, limit: 10 } } as Section, // a rail: more than one screen
    extra(key, "categoryRows", "home-category-rows"),
    ...(more.home ?? []),
    extra(key, "highlights", "home-highlights"),
    about!,
    cta!,
  ];
  base[1]!.sections = [...base[1]!.sections, ...(more.products ?? [])];
  base[3]!.sections = [...base[3]!.sections, ...(more.about ?? [])];
  base[4]!.sections = [...base[4]!.sections, ...(more.contact ?? [])];
  return base;
}

const settings = (primaryColor: string): TemplateSettingsInput => ({ primaryColor, direction: "rtl", contact: emptyContact, social: emptySocial });

/** The eight business themes (2026-11). Their starter copy matches the business category each one is suggested for. */
const KIT_DEFINITIONS: TemplateDefinition[] = [
  { key: "bazaar", name: "بازار", version: 1, settings: settings("#0e7c66"), pages: kitPages("bazaar", { heroTitle: "هر چه لازم دارید، یک‌جا", heroSubtitle: "محصولات متنوع با ارسال سریع و پرداخت امن", cta: "مشاهده محصولات", aboutTitle: "درباره ما", aboutBody: "فروشگاه ما با هدف ارائه بهترین محصولات راه‌اندازی شده است. این متن را از بخش ویرایش تغییر دهید." }, "پرفروش‌ها") },
  { key: "circuit", name: "مدار", version: 1, settings: settings("#2e5bff"), pages: kitPages("circuit", { heroTitle: "کالای دیجیتال با گارانتی معتبر", heroSubtitle: "مشخصات روشن، موجودی واقعی و مشاوره‌ی خرید", cta: "مشاهده محصولات", aboutTitle: "درباره فروشگاه", aboutBody: "ما کالای دیجیتال اصل را با مشخصات روشن و پشتیبانی عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "تازه‌ها") },
  { key: "sormeh", name: "سرمه", version: 1, settings: settings("#b4466a"), pages: kitPages("sormeh", { heroTitle: "روتین ساده برای پوستی که نفس بکشد", heroSubtitle: "محصولات اصل آرایشی و مراقبتی، انتخاب‌شده برای نوع پوست شما", cta: "مشاهده محصولات", aboutTitle: "درباره ما", aboutBody: "ما محصولات اصل آرایشی و بهداشتی را با مشاوره عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "محبوب این فصل") },
  { key: "dookht", name: "دوخت", version: 1, settings: settings("#2c3e7a"), pages: kitPages("dookht", { heroTitle: "کلکسیون تازه", heroSubtitle: "پوشاک راحت و خوش‌دوخت برای هر روز", cta: "خرید کنید", aboutTitle: "درباره برند ما", aboutBody: "برند ما پوشاک راحت و شیک را برای هر سلیقه‌ای ارائه می‌دهد. این متن را از بخش ویرایش تغییر دهید." }, "تازه رسیده", { products: [extra("dookht", "sizeGuide", "products-size-guide")] }) },
  { key: "arcade", name: "آرکید", version: 1, settings: settings("#6d4dff"), pages: kitPages("arcade", { heroTitle: "اشتراک و گیفت‌کارت، با تحویل سریع", heroSubtitle: "کد و راهنمای فعال‌سازی برای هر محصول", cta: "انتخاب محصول", aboutTitle: "درباره ما", aboutBody: "ما اشتراک‌ها و محصولات دیجیتال را با راهنمای فعال‌سازی و پشتیبانی عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "پرفروش‌ها", { home: [extra("arcade", "steps", "home-steps")] }) },
  { key: "sofreh", name: "سفره", version: 1, settings: settings("#5f7f2e"), pages: kitPages("sofreh", { heroTitle: "طعم خانگی، تازه هر روز", heroSubtitle: "قهوه‌ی تازه‌برشته، شیرینی روز و خوراکی‌های محلی", cta: "مشاهده محصولات", aboutTitle: "داستان ما", aboutBody: "ما با عشق قهوه و مواد غذایی باکیفیت تهیه و عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "خرید برای خانه", { home: [extra("sofreh", "menu", "home-menu"), extra("sofreh", "hours", "home-hours")], contact: [extra("sofreh", "hours", "contact-hours")] }) },
  { key: "golkhaneh", name: "گلخانه", version: 1, settings: settings("#b33a5e"), pages: kitPages("golkhaneh", { heroTitle: "گلی که حرف شما را می‌زند", heroSubtitle: "دسته‌گل تازه و گیاه سالم برای هر مناسبت", cta: "انتخاب گل", aboutTitle: "درباره ما", aboutBody: "ما گل و گیاه تازه را با بسته‌بندی زیبا و ارسال سریع عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "دسته‌گل‌های امروز", { home: [extra("golkhaneh", "delivery", "home-delivery")] }) },
  { key: "khaneh", name: "خانه", version: 1, settings: settings("#0f6e74"), pages: kitPages("khaneh", { heroTitle: "لوازم خانگی مطمئن برای خانهٔ شما", heroSubtitle: "کالاهای اصل با گارانتی و مشخصات روشن", cta: "مشاهده محصولات", aboutTitle: "درباره فروشگاه", aboutBody: "ما لوازم خانگی معتبر را با راهنمایی روشن و پشتیبانی عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید." }, "پرفروش‌ها") },
];

function refreshedDefinition(definition: TemplateDefinition): TemplateDefinition {
  const priority = definition.key === "sofreh" ? "home-menu" : definition.key === "golkhaneh" ? "home-delivery" : null;
  return {
    ...definition,
    version: 2,
    settings: definition.key === "golkhaneh" ? settings("#34604b") : definition.settings,
    pages: definition.pages.map((page) => {
      const section = page.sections.find((item) => item.id === priority);
      if (!section || page.type !== "HOME") return page;
      const [hero, ...rest] = page.sections;
      return { ...page, sections: [hero!, section, ...rest.filter((item) => item !== section)] };
    }),
  };
}

/** Every seeded template: the eight business themes, then the MVP themes. Existing versions are immutable; add new versions instead. */
const PREVIOUS_DEFINITIONS: TemplateDefinition[] = [
  ...KIT_DEFINITIONS,
  ...KIT_DEFINITIONS.map(refreshedDefinition),
  ...KIT_DEFINITIONS.filter((definition) => definition.key !== "bazaar").map((definition) => ({ ...refreshedDefinition(definition), version: 3 })),
  {
    key: "bazaar", name: "بازار", version: 3, settings: settings("#0e7c66"),
    pages: kitPages("bazaar", {
      heroTitle: "هر چه لازم دارید، یک‌جا",
      heroSubtitle: "از کالاهای خانه تا لوازم دیجیتال و وسایل روزمره",
      cta: "مشاهده محصولات",
      aboutTitle: "درباره فروشگاه",
      aboutBody: "مجموعه‌ای از کالاهای مورد نیاز روزمره را در فروشگاه ما پیدا کنید.",
    }, "منتخب فروشگاه").map((page) => ({
      ...page,
      sections: page.sections.map((section) => {
        if (section.type === "bazaar.promos") {
          return { ...section, props: { ...section.props, items: "کالاهای خانه | لوازم کاربردی برای فضای زندگی | لوازم خانه\nکالای دیجیتال | ابزارهای کار و سرگرمی | کالای دیجیتال" } };
        }
        if (section.type === "bazaar.highlights") {
          return { ...section, props: { ...section.props, items: "راهنمای خرید: اطلاعات کالا در صفحهٔ محصول\nپشتیبانی: راه‌های تماس در صفحهٔ فروشگاه" } };
        }
        return section;
      }),
    })),
  },
  {
    key: "coffee",
    name: "قهوه و مواد غذایی",
    version: 1,
    settings: { primaryColor: "#8b5a2b", direction: "rtl", contact: emptyContact, social: emptySocial },
    pages: pages({
      heroTitle: "قهوه تازه، هر روز",
      heroSubtitle: "دانه‌های برشته‌شده و محصولات خوش‌طعم برای شروع بهتر روز شما",
      cta: "مشاهده محصولات",
      aboutTitle: "داستان ما",
      aboutBody: "ما با عشق قهوه و مواد غذایی باکیفیت تهیه و عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید.",
    }),
  },
  {
    key: "fashion",
    name: "پوشاک",
    version: 1,
    settings: { primaryColor: "#111827", direction: "rtl", contact: emptyContact, social: emptySocial },
    pages: pages({
      heroTitle: "استایل خودتان را پیدا کنید",
      heroSubtitle: "جدیدترین مدل‌های پوشاک با کیفیت و قیمت مناسب",
      cta: "خرید کنید",
      aboutTitle: "درباره برند ما",
      aboutBody: "برند ما پوشاک راحت و شیک را برای هر سلیقه‌ای ارائه می‌دهد. این متن را از بخش ویرایش تغییر دهید.",
    }),
  },
  {
    key: "appliances",
    name: "لوازم خانگی",
    version: 1,
    settings: { primaryColor: "#1664c0", direction: "rtl", contact: emptyContact, social: emptySocial },
    pages: pages({
      heroTitle: "لوازم خانگی مطمئن برای خانهٔ شما",
      heroSubtitle: "کالاهای اصل با گارانتی و مشخصات روشن",
      cta: "مشاهده محصولات",
      aboutTitle: "درباره فروشگاه",
      aboutBody: "ما لوازم خانگی معتبر را با راهنمایی روشن و پشتیبانی عرضه می‌کنیم. این متن را از بخش ویرایش تغییر دهید.",
    }),
  },
  {
    key: "general",
    name: "فروشگاه عمومی",
    version: 1,
    settings: { primaryColor: "#2563eb", direction: "rtl", contact: emptyContact, social: emptySocial },
    pages: pages({
      heroTitle: "به فروشگاه ما خوش آمدید",
      heroSubtitle: "محصولات متنوع با کیفیت مطمئن",
      cta: "مشاهده محصولات",
      aboutTitle: "درباره ما",
      aboutBody: "فروشگاه ما با هدف ارائه بهترین محصولات راه‌اندازی شده است. این متن را از بخش ویرایش تغییر دهید.",
    }),
  },
];

const order: Record<LandingKey, readonly string[]> = {
  bazaar: ["hero", "discovery", "shelf", "campaign", "spotlight", "featured", "categoryRows", "available", "highlights", "guide", "about", "cta"],
  circuit: ["hero", "discovery", "campaign", "spotlight", "shelf", "featured", "available", "categoryRows", "guide", "highlights", "about", "cta"],
  sormeh: ["hero", "discovery", "featured", "campaign", "spotlight", "shelf", "available", "categoryRows", "guide", "highlights", "about", "cta"],
  dookht: ["hero", "campaign", "discovery", "spotlight", "featured", "shelf", "available", "guide", "highlights", "about", "cta"],
  arcade: ["hero", "discovery", "shelf", "steps", "campaign", "spotlight", "featured", "available", "guide", "highlights", "about", "cta"],
  sofreh: ["hero", "menu", "discovery", "featured", "campaign", "spotlight", "hours", "shelf", "available", "guide", "highlights", "about", "cta"],
  golkhaneh: ["hero", "discovery", "shelf", "delivery", "campaign", "spotlight", "featured", "available", "categoryRows", "guide", "highlights", "about", "cta"],
  khaneh: ["hero", "discovery", "campaign", "spotlight", "featured", "shelf", "categoryRows", "available", "guide", "highlights", "about", "cta"],
};

function landingDefinition(base: TemplateDefinition, key: LandingKey): TemplateDefinition {
  const theme = KIT_THEMES_V4.find((item) => item.key === key)!;
  const copy = landingCopy(key);
  const section = (name: "discovery" | "campaign" | "shelf" | "guide" | "spotlight", id: string = name): Section => {
    const definition = theme.sectionDefinitions.find((item) => item.type === `${key}.${name}`)!;
    return { id: `home-${id}`, type: definition.type, props: { ...definition.defaults } } as Section;
  };
  const primaryColor = key === "bazaar" ? "#ab2c42" : key === "circuit" ? "#2348bd" : base.settings.primaryColor;
  return { ...base, version: 4, settings: { ...base.settings, primaryColor }, pages: base.pages.map((page) => {
    if (page.type !== "HOME") return page;
    const original = Object.fromEntries(page.sections.map((item) => [item.id.replace(/^home-/, ""), item]));
    const hero = page.sections.find((item) => item.type === "hero");
    const featured = page.sections.find((item) => item.type === "featuredProducts");
    if (!hero || hero.type !== "hero" || !featured || featured.type !== "featuredProducts") throw new Error(`Missing home blocks: ${key}`);
    const seeds: Record<string, Section | undefined> = {
      ...original,
      hero: { ...hero, props: { ...hero.props, title: copy.title, subtitle: copy.subtitle } },
      featured: { ...featured, props: { title: key === "sormeh" ? featured.props.title : "منتخب فروشگاه", limit: 3 } },
      categoryRows: original["category-rows"],
      discovery: section("discovery"),
      shelf: section("shelf"),
      available: { ...section("shelf", "available"), props: { ...section("shelf").props, title: copy.available, availability: 1, limit: 4 } } as Section,
      campaign: section("campaign"),
      guide: section("guide"),
      spotlight: section("spotlight"),
    };
    return { ...page, sections: order[key].flatMap((id) => seeds[id] ? [seeds[id]] : []) };
  }) };
}

/**
 * Sofreh v5: the v4 pages with an online coffee shop's starter copy and order (no café menu or opening hours on the home page; the
 * contact page keeps a support-hours block). Every section type exists in v4, so the published v4 keeps rendering as before.
 */
function sofrehShopDefinition(v4: TemplateDefinition): TemplateDefinition {
  const theme = KIT_THEMES_V5.find((item) => item.key === "sofreh")!;
  const defaults = (type: string) => ({ ...theme.sectionDefinitions.find((item) => item.type === type)!.defaults });
  const block = (id: string, type: string, props: Record<string, unknown> = {}) => ({ id, type, props: { ...defaults(type), ...props } }) as Section;
  const hours = { title: "ساعت پاسخ‌گویی", items: "شنبه تا چهارشنبه: ۹ تا ۲۱\nپنجشنبه: ۹ تا ۱۸", note: "" };
  const story = "قهوه را هر هفته در دسته‌های کوچک برشته می‌کنیم و بعد از استراحت دانه، تازه بسته‌بندی و ارسال می‌کنیم. این متن را از بخش ویرایش تغییر دهید.";
  return {
    ...v4,
    version: 5,
    settings: { ...v4.settings, primaryColor: "#6b4226" },
    pages: v4.pages.map((page) => {
      if (page.type === "HOME") {
        const hero = page.sections.find((item) => item.type === "hero");
        if (!hero || hero.type !== "hero") throw new Error("Missing sofreh hero");
        return { ...page, sections: [
          { ...hero, props: { ...hero.props, title: "قهوهٔ تازه‌برشته، تا فنجان شما", subtitle: "دانهٔ قهوه، دستگاه و ابزار دم‌آوری را یکجا بخرید؛ بسته‌بندی تازه و ارسال به سراسر ایران.", buttonText: "خرید قهوه", buttonLink: "/products" } },
          block("home-discovery", "sofreh.discovery", { title: "هرچه برای یک فنجان خوب لازم است", limit: 6 }),
          { id: "home-featured", type: "featuredProducts", props: { title: "قهوه‌ها و ابزار منتخب", limit: 8 } } as Section,
          block("home-campaign", "sofreh.campaign", { title: "دم‌آوری در خانه را ساده کنید", body: "از دریپر و موکاپات تا آسیاب دستی؛ ابزار مناسب روش دم‌آوری‌تان را پیدا کنید.", action: "مشاهدهٔ همهٔ محصولات" }),
          block("home-shelf", "sofreh.shelf", { title: "تازه‌های فروشگاه", limit: 8 }),
          block("home-guide", "sofreh.guide", { title: "راهنمای دم‌آوری", items: "اسپرسو|۱۸ گرم قهوهٔ آسیاب ریز؛ ۳۶ گرم عصاره در ۲۵ تا ۳۰ ثانیه.\nموکاپات|آسیاب متوسط رو به ریز، آب داغ در مخزن و حرارت ملایم.\nفرنچ‌پرس|آسیاب درشت؛ ۴ دقیقه دم و فشار آرام پیستون.\nقهوهٔ ترک|آسیاب پودری، آب سرد و حرارت کم؛ پیش از جوش آمدن بردارید." }),
          block("home-highlights", "sofreh.highlights", { title: "", items: "تازه‌برشته: برشت هر هفته\nآسیاب به سفارش: مناسب روش دم‌آوری شما\nارسال سراسری: بسته‌بندی ایمن\nمشاورهٔ خرید: پیش از سفارش بپرسید" }),
          block("home-spotlight", "sofreh.spotlight", { title: "برای شروع پیشنهاد می‌کنیم", body: "", limit: 3 }),
          { id: "home-about", type: "imageText", props: { title: "از دانه تا بسته‌بندی", body: story, imageId: null } } as Section,
          { id: "home-cta", type: "callToAction", props: { title: "برای انتخاب قهوه راهنمایی می‌خواهید؟", buttonText: "تماس با ما", buttonLink: "/contact" } } as Section,
        ] };
      }
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ ما", body: story } } as Section : item) };
      if (page.type === "CONTACT") return { ...page, sections: page.sections.map((item) => item.type === "sofreh.hours" ? { ...item, props: hours } as Section : item) };
      return page;
    }),
  };
}

/** Builds a starter section of a v5 theme: the section's own defaults, with this starter's copy on top. */
const starterBlock = (key: KitKey) => (id: string, type: string, props: Record<string, unknown> = {}) =>
  ({ id, type, props: { ...KIT_THEMES_V5.find((item) => item.key === key)!.sectionDefinitions.find((item) => item.type === type)!.defaults, ...props } }) as Section;

/**
 * Bazaar v5: categories first, a slim promotion band instead of a big hero, two different product shelves and a board of departments.
 * Every section type exists in v4, so the published v4 keeps rendering as before and a v4 store can switch without losing content.
 */
function bazaarStallDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("bazaar");
  const story = "کالاهای روزمرهٔ خانه و کار را یک‌جا جمع کرده‌ایم تا خرید کوتاه‌تر شود. این متن را از بخش ویرایش تغییر دهید.";
  return {
    ...v4,
    version: 5,
    settings: { ...v4.settings, primaryColor: "#a8121f" },
    pages: v4.pages.map((page) => {
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ فروشگاه", body: story } } as Section : item) };
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      if (!hero || hero.type !== "hero") throw new Error("Missing bazaar hero");
      return { ...page, sections: [
        block("home-discovery", "bazaar.discovery", { title: "دسته‌های بازار", limit: 10 }),
        { ...hero, props: { ...hero.props, title: "خرید روزانه، همه از یک‌جا", subtitle: "از آشپزخانه تا میز کار، کالاهای هر روز را کنار هم ببینید.", buttonText: "دیدن همهٔ کالاها", buttonLink: "/products" } },
        block("home-shelf", "bazaar.shelf", { title: "تازه‌ها", limit: 10 }),
        block("home-promos", "bazaar.promos", { items: "آشپزخانه را تازه کنید | ماگ، کاسه و کتری برای هر روز | آشپزخانه\nمیز کار مرتب | هدفون و ماوس بی‌سیم | کالای دیجیتال" }),
        { id: "home-featured", type: "featuredProducts", props: { title: "پرفروش‌ها", limit: 9 } } as Section,
        block("home-category-rows", "bazaar.categoryRows", { categories: 3, limit: 4 }),
        block("home-campaign", "bazaar.campaign", { title: "یک هدیهٔ کوچک، آماده در چند دقیقه", body: "ماگ، دفتر یا ساعت رومیزی؛ هدیه را از میان کالاهای موجود انتخاب کنید.", action: "انتخاب هدیه" }),
        block("home-guide", "bazaar.guide", { title: "پیش از خرید", items: "انتخاب کالا|از دسته‌ها یا جست‌وجو شروع کنید و کالاها را با قیمت محدود کنید.\nبررسی مشخصات|مشخصات، موجودی و قیمت هر کالا در صفحهٔ خودش آمده است.\nثبت سفارش|نشانی را وارد کنید و روش ارسال و پرداخت را برگزینید." }),
        { id: "home-about", type: "imageText", props: { title: "دربارهٔ فروشگاه", body: story, imageId: null } } as Section,
        block("home-highlights", "bazaar.highlights", { title: "", items: "قیمت روشن: همان که در صفحهٔ کالا می‌بینید\nموجودی واقعی: پیش از خرید پیداست\nپرداخت امن: از درگاه بانکی\nپشتیبانی: از راه‌های تماس فروشگاه" }),
      ] };
    }),
  };
}

/** Sormeh v5: needs as words, three products at a time, one product close up. Every section type exists in v4, so a v4 store can switch. */
function sormehKohlDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("sormeh");
  const story = "محصولات را با وسواس کنار هم گذاشته‌ایم تا انتخاب ساده بماند: چند عطر، چند رنگ و مراقبت روزانه. این متن را از بخش ویرایش تغییر دهید.";
  return {
    ...v4,
    version: 5,
    settings: { ...v4.settings, primaryColor: "#a62f5a" },
    pages: v4.pages.map((page) => {
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ ما", body: story } } as Section : item) };
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      if (!hero || hero.type !== "hero") throw new Error("Missing sormeh hero");
      return { ...page, sections: [
        { ...hero, props: { ...hero.props, title: "زیبایی، به سبک خودتان", subtitle: "عطر، رنگ و مراقبت روزانه؛ کم، دقیق و برای هر روز.", buttonText: "دیدن محصولات", buttonLink: "/products" } },
        block("home-discovery", "sormeh.discovery", { title: "امروز دنبال چه هستید؟", limit: 6 }),
        { id: "home-featured", type: "featuredProducts", props: { title: "محبوب این فصل", limit: 3 } } as Section,
        block("home-campaign", "sormeh.campaign", { title: "چند دقیقه برای پوستتان", body: "یک سرم سبک و یک کرم روزانه برای شروع کافی است.", category: "مراقبت پوست", action: "دیدن مراقبت پوست" }),
        block("home-spotlight", "sormeh.spotlight", { title: "از نزدیک", body: "", limit: 3 }),
        block("home-shelf", "sormeh.shelf", { title: "همهٔ قفسه", limit: 8 }),
        block("home-guide", "sormeh.guide", { title: "پیش از انتخاب", items: "رنگ رژ لب|رنگ را در نور روز ببینید؛ پوشش مات کمی تیره‌تر دیده می‌شود.\nعطر|نت آغازین زود می‌پرد؛ نت پایانی بویی است که روی پوست می‌ماند.\nمراقبت پوست|محصول تازه را اول روی بخش کوچکی از پوست امتحان کنید." }),
        { id: "home-about", type: "imageText", props: { title: "دربارهٔ ما", body: story, imageId: null } } as Section,
        block("home-highlights", "sormeh.highlights", { title: "", items: "مشخصات روشن: در صفحهٔ هر محصول\nموجودی واقعی: پیش از خرید پیداست\nپرداخت امن: از درگاه بانکی" }),
        { id: "home-cta", type: "callToAction", props: { title: "برای انتخاب کمک می‌خواهید؟", buttonText: "از ما بپرسید", buttonLink: "/contact" } } as Section,
      ] };
    }),
  };
}

/** Dookht v5: a cover, the departments as photos side by side, an uneven spread and one outfit. Every section type exists in v4. */
function dookhtIssueDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("dookht");
  const story = "لباس را برای پوشیدن می‌دوزیم، نه برای یک فصل: برش ساده، پارچهٔ خوب و جزئیاتی که از نزدیک پیداست. این متن را از بخش ویرایش تغییر دهید.";
  return {
    ...v4,
    version: 5,
    pages: v4.pages.map((page) => {
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ ما", body: story } } as Section : item) };
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      if (!hero || hero.type !== "hero") throw new Error("Missing dookht hero");
      return { ...page, sections: [
        { ...hero, props: { ...hero.props, title: "کمد این فصل", subtitle: "چند لباس که با هم جور درمی‌آیند، برای هر روز.", buttonText: "دیدن کلکسیون", buttonLink: "/products" } },
        block("home-discovery", "dookht.discovery", { title: "از کمد بردارید", limit: 6 }),
        { id: "home-featured", type: "featuredProducts", props: { title: "تازه از کارگاه", limit: 6 } } as Section,
        block("home-campaign", "dookht.campaign", { title: "یک کیف، برای همهٔ این‌ها", body: "رنگ خرمایی کنار کرم، سرمه‌ای و خاکی می‌نشیند.", category: "کیف و کفش", action: "دیدن کیف و کفش" }),
        block("home-spotlight", "dookht.spotlight", { title: "یک ست کامل", body: "از هر بخش یک تکه، کنار هم.", limit: 4 }),
        block("home-guide", "dookht.guide", { title: "پیش از سفارش", items: "اندازه|یک لباس مشابه را صاف بخوابانید، دور سینه و قد را اندازه بگیرید و با جدول سایز مقایسه کنید.\nنگهداری|برچسب داخل لباس را ببینید؛ بافت را آویزان نکنید و کتان را کمی نم‌دار اتو بزنید." }),
        { id: "home-about", type: "imageText", props: { title: "دربارهٔ ما", body: story, imageId: null } } as Section,
        block("home-highlights", "dookht.highlights", { title: "", items: "جدول سایز: در صفحهٔ هر لباس\nموجودی: پیش از خرید پیداست\nپرداخت: از درگاه بانکی" }),
        { id: "home-cta", type: "callToAction", props: { title: "در انتخاب سایز شک دارید؟", buttonText: "از ما بپرسید", buttonLink: "/contact" } } as Section,
      ] };
    }),
  };
}

/** Arcade v5: platforms first, then tickets, the way from payment to activation and the codes in stock. Every section type exists in v4. */
function arcadeTicketDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("arcade");
  return {
    ...v4,
    version: 5,
    pages: v4.pages.map((page) => {
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      const about = page.sections.find((item) => item.type === "imageText");
      if (!hero || hero.type !== "hero" || !about) throw new Error("Missing arcade home blocks");
      return { ...page, sections: [
        { ...hero, props: { ...hero.props, title: "کد را بگیرید، بازی را شروع کنید", subtitle: "اعتبار، اشتراک و نسخهٔ دیجیتال؛ پلتفرم و ریجن هر کد پیش از خرید روی کارتش نوشته شده.", buttonText: "دیدن همهٔ کدها", buttonLink: "/products" } },
        block("home-discovery", "arcade.discovery", { title: "روی چه چیزی بازی می‌کنید؟", limit: 8 }),
        { id: "home-featured", type: "featuredProducts", props: { title: "کدهای منتخب", limit: 6 } } as Section,
        block("home-steps", "arcade.steps"),
        block("home-campaign", "arcade.campaign", { title: "کنسول را روشن کنید، بقیه‌اش با یک کد", body: "اعتبار و اشتراک کنسول، با ریجنی که روی هر کارت نوشته شده.", category: "کنسول", action: "کدهای کنسول" }),
        block("home-available", "arcade.shelf", { title: "همین حالا موجود", availability: 1, limit: 6 }),
        block("home-guide", "arcade.guide", { title: "پیش از انتخاب کد", items: "ریجن حساب|کشور یا منطقهٔ حساب خودتان را با ریجن نوشته‌شده روی کارت یکی کنید؛ کد ریجن دیگر روی حساب شما فعال نمی‌شود.\nپلتفرم|کد کنسول روی کامپیوتر کار نمی‌کند. دستگاهی را انتخاب کنید که با آن بازی می‌کنید.\nفعال‌سازی|کد را در بخش «استفاده از کد» همان پلتفرم وارد کنید و تا پایان فعال‌سازی نگهش دارید." }),
        about,
        block("home-highlights", "arcade.highlights", { title: "", items: "پلتفرم و ریجن: روی هر کارت\nموجودی: پیش از خرید پیداست\nپرداخت: از درگاه بانکی" }),
        { id: "home-cta", type: "callToAction", props: { title: "کد فعال نشد؟", buttonText: "پیام به پشتیبانی", buttonLink: "/contact" } } as Section,
      ] };
    }),
  };
}

/** Sofreh v6: beans and brewing tools as a list with dotted leaders, a starter set, recipes and a board with the hours for phone orders. */
function sofrehClothDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("sofreh");
  const story = "دانه‌ها را در دسته‌های کوچک برشته می‌کنیم و کنارشان فقط ابزاری را می‌گذاریم که خودمان با آن قهوه دم می‌کنیم. این متن را از بخش ویرایش تغییر دهید.";
  const hours = { title: "ساعت سفارش تلفنی", items: "شنبه تا چهارشنبه: ۹ تا ۲۱\nپنجشنبه: ۹ تا ۱۸\nجمعه: تعطیل", note: "سفارش از سایت همیشه باز است." };
  return {
    ...v4,
    version: 6,
    settings: { ...v4.settings, primaryColor: "#7a2e1d" },
    pages: v4.pages.map((page) => {
      if (page.type === "HOME") {
        const hero = page.sections.find((item) => item.type === "hero");
        if (!hero || hero.type !== "hero") throw new Error("Missing sofreh hero");
        return { ...page, sections: [
          { ...hero, props: { ...hero.props, title: "سفرهٔ قهوه را بچینید", subtitle: "دانهٔ برشته، دریپر، کتری و فنجان؛ همه در یک فهرست، با قیمت و درجهٔ رست.", buttonText: "دیدن فهرست", buttonLink: "/products" } },
          block("home-discovery", "sofreh.discovery", { title: "از کجا شروع کنیم؟", limit: 6 }),
          { id: "home-featured", type: "featuredProducts", props: { title: "فهرست قهوه و ابزار", limit: 8 } } as Section,
          block("home-spotlight", "sofreh.spotlight", { title: "برای اولین فنجان خانگی", body: "از هر دسته یک قلم؛ دانه، ابزار دم‌آوری و فنجان.", limit: 3 }),
          block("home-campaign", "sofreh.campaign", { title: "کافه را به آشپزخانه بیاورید", body: "با یک دریپر و یک کتری گردن‌باریک، دم‌آوری دستی در خانه شدنی است.", category: "دم‌آوری", action: "ابزار دم‌آوری" }),
          block("home-guide", "sofreh.guide", { title: "چطور دم کنیم؟", items: "دریپر|۱۵ گرم قهوهٔ آسیاب متوسط، ۲۵۰ گرم آب ۹۳ درجه، حدود سه دقیقه.\nفرنچ‌پرس|۳۰ گرم قهوهٔ آسیاب درشت، ۴۵۰ گرم آب، چهار دقیقه صبر و فشار آرام.\nموکاپات|آسیاب متوسط رو به ریز، آب داغ در مخزن و حرارت ملایم.\nقهوه‌جوش|۷ گرم قهوهٔ پودری در ۷۰ گرم آب سرد؛ پیش از جوشیدن بردارید." }),
          block("home-hours", "sofreh.hours", hours),
          { id: "home-about", type: "imageText", props: { title: "از دانه تا فنجان", body: story, imageId: null } } as Section,
          block("home-highlights", "sofreh.highlights", { title: "", items: "درجهٔ رست: کنار نام هر قهوه\nوزن خالص: روی هر پاکت\nسفارش تلفنی: در ساعت‌های تابلو" }),
          { id: "home-cta", type: "callToAction", props: { title: "نمی‌دانید کدام دانه به ذائقه‌تان می‌خورد؟", buttonText: "از ما بپرسید", buttonLink: "/contact" } } as Section,
        ] };
      }
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ ما", body: story } } as Section : item) };
      if (page.type === "CONTACT") return { ...page, sections: page.sections.map((item) => item.type === "sofreh.hours" ? { ...item, props: hours } as Section : item) };
      return page;
    }),
  };
}

/** Circuit v5: numbers first. A dark hero with the specs of a real product, an index of departments, spec rows, a comparison and a price list. */
function circuitSheetDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("circuit");
  const story = "مشخصات هر کالا را کامل و یک‌شکل می‌نویسیم تا مقایسه ساده و انتخاب روشن باشد. این متن را از بخش ویرایش تغییر دهید.";
  return {
    ...v4,
    version: 5,
    settings: { ...v4.settings, primaryColor: "#1f55e0" },
    pages: v4.pages.map((page) => {
      if (page.type === "ABOUT") return { ...page, sections: page.sections.map((item) => item.type === "richText" ? { ...item, props: { ...item.props, title: "دربارهٔ فروشگاه", body: story } } as Section : item) };
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      if (!hero || hero.type !== "hero") throw new Error("Missing circuit hero");
      return { ...page, sections: [
        { ...hero, props: { ...hero.props, title: "اول مشخصات، بعد خرید", subtitle: "لپ‌تاپ، موبایل و لوازم جانبی را با عدد و جدول انتخاب کنید.", buttonText: "دیدن همهٔ کالاها", buttonLink: "/products" } },
        block("home-discovery", "circuit.discovery", { title: "از کجا شروع کنیم؟", limit: 6 }),
        { id: "home-featured", type: "featuredProducts", props: { title: "پیشنهاد فروشگاه", limit: 4 } } as Section,
        block("home-spotlight", "circuit.spotlight", { title: "کدام برای شما بهتر است؟", body: "ردیف‌های پررنگ، تفاوت کالاها را نشان می‌دهند.", limit: 3 }),
        block("home-campaign", "circuit.campaign", { title: "میز کار خودتان را بچینید", body: "کیبورد، ماوس و هاب؛ وسایلی که کار هر روز را راحت‌تر می‌کنند.", category: "لوازم جانبی", action: "دیدن لوازم جانبی" }),
        block("home-shelf", "circuit.shelf", { title: "لیست قیمت", limit: 8 }),
        block("home-guide", "circuit.guide", { title: "پیش از خرید بررسی کنید", items: "درگاه‌ها|پیش از خرید لوازم جانبی، نوع درگاه دستگاه خود را در مشخصات ببینید.\nحافظه|عکس و بازی جای زیادی می‌گیرند؛ حافظه را کمی بیشتر از نیاز امروز انتخاب کنید.\nوزن|اگر دستگاه را هر روز همراه می‌برید، وزن آن را هم مقایسه کنید." }),
        { id: "home-about", type: "imageText", props: { title: "دربارهٔ فروشگاه", body: story, imageId: null } } as Section,
        block("home-highlights", "circuit.highlights", { title: "", items: "مشخصات کامل: در صفحهٔ هر کالا\nموجودی واقعی: پیش از خرید پیداست\nپرداخت امن: از درگاه بانکی\nپشتیبانی: از راه‌های تماس فروشگاه" }),
        { id: "home-cta", type: "callToAction", props: { title: "کالای خود را پیدا نکردید؟", buttonText: "تماس با فروشگاه", buttonLink: "/contact" } } as Section,
      ] };
    }),
  };
}

/** Golkhaneh v5: categories are occasions, and every flower can carry a card. */
function golkhanehGlassDefinition(v4: TemplateDefinition): TemplateDefinition {
  const block = starterBlock("golkhaneh");
  return {
    ...v4,
    version: 5,
    pages: v4.pages.map((page) => {
      if (page.type !== "HOME") return page;
      const hero = page.sections.find((item) => item.type === "hero");
      const about = page.sections.find((item) => item.type === "imageText");
      if (!hero || hero.type !== "hero" || !about) throw new Error("Missing golkhaneh home blocks");
      return { ...page, sections: [
        { ...hero, props: { ...hero.props, title: "گلی که حرف شما را می‌زند", subtitle: "مناسبت را انتخاب کنید، گل را بردارید و متن کارتش را خودتان بنویسید.", buttonText: "انتخاب گل", buttonLink: "/products" } },
        block("home-discovery", "golkhaneh.discovery", { title: "برای چه مناسبتی؟", limit: 8 }),
        { id: "home-featured", type: "featuredProducts", props: { title: "گل‌های این هفته", limit: 4 } } as Section,
        block("home-delivery", "golkhaneh.delivery"),
        block("home-spotlight", "golkhaneh.spotlight", { title: "روی کارت چه بنویسیم؟", body: "در صفحهٔ هر گل مناسبت را انتخاب کنید؛ متن آماده را بردارید یا به دلخواه عوضش کنید.", limit: 3 }),
        block("home-campaign", "golkhaneh.campaign", { title: "گل، بدون مناسبت", body: "یک دسته لاله روی میز، حال یک هفتهٔ معمولی را عوض می‌کند.", category: "", action: "دیدن همهٔ گل‌ها" }),
        block("home-guide", "golkhaneh.guide", { title: "تا گل بیشتر بماند", items: "روز اول|ته ساقه‌ها را دو سانتی‌متر مورب ببرید و برگ‌های زیر آب را جدا کنید.\nهر دو روز|آب گلدان را عوض کنید و گلدان را بشویید.\nجای گلدان|دور از آفتاب مستقیم، بخاری و ظرف میوه.\nگیاه گلدانی|وقتی دو سانتی‌متر بالای خاک خشک شد آب بدهید، نه زودتر." }),
        about,
        { id: "home-cta", type: "callToAction", props: { title: "سفارش خاصی در ذهن دارید؟", buttonText: "با گل‌فروش حرف بزنید", buttonLink: "/contact" } } as Section,
      ] };
    }),
  };
}

const LANDING_DEFINITIONS = LANDING_KEYS.map((key) => landingDefinition(PREVIOUS_DEFINITIONS.find((item) => item.key === key && item.version === 3)!, key));

export const TEMPLATE_DEFINITIONS: TemplateDefinition[] = [
  ...PREVIOUS_DEFINITIONS,
  ...LANDING_DEFINITIONS,
  bazaarStallDefinition(LANDING_DEFINITIONS.find((item) => item.key === "bazaar")!),
  circuitSheetDefinition(LANDING_DEFINITIONS.find((item) => item.key === "circuit")!),
  sormehKohlDefinition(LANDING_DEFINITIONS.find((item) => item.key === "sormeh")!),
  dookhtIssueDefinition(LANDING_DEFINITIONS.find((item) => item.key === "dookht")!),
  arcadeTicketDefinition(LANDING_DEFINITIONS.find((item) => item.key === "arcade")!),
  sofrehShopDefinition(LANDING_DEFINITIONS.find((item) => item.key === "sofreh")!),
  sofrehClothDefinition(LANDING_DEFINITIONS.find((item) => item.key === "sofreh")!),
  golkhanehGlassDefinition(LANDING_DEFINITIONS.find((item) => item.key === "golkhaneh")!),
];

export const templateDefinitionSchema = z.object({
  settings: templateSettingsSchema,
  pages: z.array(pageDefinitionSchema).length(5),
});

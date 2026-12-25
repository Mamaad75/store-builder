import { TEMPLATE_DEFINITIONS } from "./definitions.js";
import { storefrontDataSchema } from "./storefront-data.js";

const DEMOS = {
  bazaar: { name: "بازار روز", products: [["لوازم خانه", "ماگ سرامیکی", 285000], ["کالای دیجیتال", "هدفون بی‌سیم", 2450000], ["لوازم روزمره", "کیف پارچه‌ای", 420000]] },
  circuit: { name: "مدار دیجیتال", products: [["لپ‌تاپ", "لپ‌تاپ ۱۴ اینچی", 38900000], ["صوتی", "ایرباد بی‌سیم", 2850000], ["لوازم جانبی", "هاب USB-C", 1590000]], specs: [["نمایشگر", "۱۴ اینچ"], ["حافظه", "۵۱۲ گیگابایت"]] },
  sormeh: { name: "استودیو سُرمه", products: [["عطر", "ادوپرفیوم گل‌های بهاری", 1980000], ["آرایش", "رژ لب مخملی", 460000], ["مراقبت پوست", "کرم مرطوب‌کننده", 680000]] },
  dookht: { name: "خانهٔ دوخت", products: [["کت و بارانی", "بارانی کمربنددار", 3490000], ["بافت", "پلیور یقه‌گرد", 1450000], ["روزمره", "پیراهن کتان", 1690000]] },
  arcade: { name: "آرکید دیجیتال", products: [["گیفت‌کارت", "گیفت‌کارت بازی", 850000], ["اشتراک", "اشتراک یک‌ماهه", 420000], ["دانلود", "بستهٔ محتوای بازی", 295000]], specs: [["نوع محصول", "کد دیجیتال"], ["ریجن", "آمریکا"]] },
  sofreh: { name: "کافه سفره", products: [["قهوه", "لاتهٔ کلاسیک", 125000], ["شیرینی", "کروسان کره‌ای", 95000], ["دانهٔ قهوه", "قهوهٔ تازه‌برشته", 490000]] },
  golkhaneh: { name: "گلخانهٔ بهار", products: [["دسته‌گل", "دسته‌گل رز هلویی", 1290000], ["هدیه", "باکس گل فصل", 1680000], ["گیاه", "گلدان آپارتمانی", 540000]] },
  khaneh: { name: "خانهٔ روشن", products: [["نورپردازی", "آباژور ایستاده", 3850000], ["نشیمن", "مبل تک‌نفره", 8900000], ["دکور", "گلدان سفالی", 620000]] },
} satisfies Record<string, { name: string; products: [string, string, number][]; specs?: [string, string][] }>;

const descriptions = {
  bazaar: ["ماگ سنگی لعاب‌دار با دستهٔ راحت، برای چای و قهوهٔ روزانه.", "هدفون دورگوشی با اتصال بی‌سیم و بالشتک‌های نرم.", "کیف پارچه‌ای زیتونی برای خرید روزمره."],
  circuit: ["لپ‌تاپ سبک با بدنهٔ آلومینیومی برای کار و مطالعه.", "ایرباد سبک با کیس شارژ جمع‌وجور.", "هاب چنددرگاهی برای اتصال نمایشگر و وسایل جانبی."],
  sormeh: ["رایحه‌ای لطیف با نت‌های گل سفید و چوب صندل.", "رنگ رز ملایم با پوشش مات و بافت سبک.", "کرم سبک برای رطوبت‌رسانی روزانه."],
  dookht: ["بارانی کرم با کمربند قابل تنظیم و برش آزاد.", "پلیور نرم با یقهٔ گرد و بافت ریز.", "پیراهن سبک کتانی برای پوشش روزمره."],
  arcade: ["اعتبار خرید برای حساب سازگار با ریجن کارت.", "دسترسی یک‌ماهه برای پلتفرم درج‌شده در مشخصات.", "بستهٔ دیجیتال برای افزودن آیتم‌های بازی."],
  sofreh: ["اسپرسوی دوبل با شیر بخارداده‌شده.", "لایه‌های خمیری سبک با کره و پوستهٔ ترد.", "دانهٔ تازه‌برشته برای دم‌آوری خانگی."],
  golkhaneh: ["رزهای هلویی با برگ‌های سبز برای تبریک و هدیه.", "گل‌های فصل در جعبهٔ هدیهٔ رومیزی.", "گیاه برگ‌دار برای نور غیرمستقیم داخل خانه."],
  khaneh: ["آباژور ایستاده با نور گرم برای گوشهٔ مطالعه.", "مبل تک‌نفرهٔ پارچه‌ای با نشیمن عمیق.", "گلدان دست‌ساز با لعاب مات."],
};

const extraSpecs: Partial<Record<keyof typeof DEMOS, [string, string][][]>> = {
  bazaar: [[["جنس", "سرامیک لعاب‌دار"], ["گنجایش", "۳۲۰ میلی‌لیتر"]]],
  circuit: [[["نمایشگر", "۱۴ اینچ"], ["حافظه", "۵۱۲ گیگابایت"]], [["اتصال", "بلوتوث"], ["شارژ", "کیس USB-C"]], [["درگاه", "USB-C"], ["خروجی", "HDMI"]]],
  arcade: [[["نوع", "کد دیجیتال"], ["ریجن", "آمریکا"]], [["مدت", "یک ماه"], ["نوع", "اشتراک"]], [["نوع", "محتوای دیجیتال"], ["فعال‌سازی", "با حساب بازی"]]],
  khaneh: [[["ارتفاع", "۱۵۰ سانتی‌متر"], ["نور", "گرم"]], [["روکش", "پارچه"], ["عرض", "۸۵ سانتی‌متر"]], [["جنس", "سفال"], ["ارتفاع", "۲۸ سانتی‌متر"]]],
};

const extendedProducts = {
  "bazaar": [
    [
      "آشپزخانه",
      "کاسهٔ سرامیکی",
      360000,
      "کاسهٔ لعاب‌دار برای سرو روزمره."
    ],
    [
      "نوشت‌افزار",
      "دفتر جلدسخت",
      190000,
      "دفتر خط‌دار با جلد مقاوم برای یادداشت."
    ],
    [
      "دکور",
      "ساعت رومیزی",
      590000,
      "ساعت جمع‌وجور برای میز کار."
    ]
  ],
  "circuit": [
    [
      "موبایل",
      "گوشی هوشمند آبی",
      16800000,
      "گوشی با بدنهٔ مات و نمایشگر بزرگ."
    ],
    [
      "قطعات و تجهیزات",
      "کیبورد مکانیکی",
      3200000,
      "کیبورد مکانیکی برای تایپ و بازی."
    ],
    [
      "گیمینگ",
      "ماوس گیمینگ سبک",
      1420000,
      "ماوس خوش‌دست با حسگر دقیق."
    ]
  ],
  "sormeh": [
    [
      "سرم و مراقبت",
      "سرم صورت",
      740000,
      "سرم سبک برای استفاده در روتین روزانه."
    ],
    [
      "آرایش چشم",
      "ریمل حجم‌دهنده",
      380000,
      "برس متراکم برای پوشش مژه‌ها."
    ],
    [
      "آرایش صورت",
      "پالت رژگونه",
      575000,
      "پالت رنگ‌های ملایم با بافت پودری."
    ]
  ],
  "dookht": [
    [
      "شلوار",
      "جین راسته",
      1950000,
      "شلوار جین با برش راسته."
    ],
    [
      "کیف و اکسسوری",
      "کیف دوشی چرمی",
      2490000,
      "کیف دوشی با بند قابل تنظیم."
    ],
    [
      "کفش",
      "کتانی جیر روشن",
      2750000,
      "کتانی سبک برای استایل روزمره."
    ]
  ],
  "arcade": [
    [
      "بازی",
      "نسخهٔ دانلودی بازی",
      935000,
      "نسخهٔ نمونه برای نمایش اطلاعات دانلود."
    ],
    [
      "عضویت",
      "اشتراک پلتفرم بازی",
      670000,
      "اشتراک نمونه با جزئیات مدت استفاده."
    ],
    [
      "اعتبار حساب",
      "کارت اعتبار دیجیتال",
      1250000,
      "اعتبار حساب برای پلتفرم درج‌شده."
    ]
  ],
  "sofreh": [
    [
      "سردنوش",
      "قهوه سرد",
      132000,
      "نوشیدنی قهوه خنک با یخ."
    ],
    [
      "کیک",
      "کیک شکلاتی",
      149000,
      "برش کیک شکلاتی برای سرو کنار قهوه."
    ],
    [
      "دم‌آوری",
      "دریپر شیشه‌ای",
      490000,
      "دریپر شیشه‌ای برای دم‌آوری دستی."
    ]
  ],
  "golkhaneh": [
    [
      "تولد",
      "دسته‌گل لاله صورتی",
      1150000,
      "لاله‌های صورتی برای هدیهٔ تولد."
    ],
    [
      "گل آپارتمانی",
      "ارکیدهٔ سفید",
      1970000,
      "ارکیدهٔ گل‌دار در گلدان رومیزی."
    ],
    [
      "قدردانی",
      "دسته‌گل ادریسی",
      1570000,
      "ادریسی آبی برای هدیه و قدردانی."
    ]
  ],
  "khaneh": [
    [
      "آشپزخانه",
      "کتری استیل",
      1840000,
      "کتری فلزی برای دم‌نوش و چای."
    ],
    [
      "میز و مبلمان",
      "میز کنارمبلی",
      3820000,
      "میز کنارمبلی با پرداخت چوب گردویی."
    ],
    [
      "پارچه و دکور",
      "کوسن لینن",
      375000,
      "کوسن با رویهٔ پارچه‌ای روشن."
    ]
  ]
} satisfies Record<keyof typeof DEMOS, [string, string, number, string][]>;

type Shop = { name: string; products: { category: string; name: string; price: number; compareAt?: number; stock: number; description: string; specs: [string, string][] }[] };

/**
 * Sofreh v5 is an online coffee shop, not a café: its own starter catalog (beans with flavour notes and roast, brewing tools) and its
 * own drawn images (`sofreh-shop-*.webp`). One category per kind, not one per product.
 */
const SOFREH_SHOP: Shop = {
  name: "قهوه‌سرای سفره",
  products: [
    { category: "قهوه", name: "اسپرسو بلند", price: 690000, stock: 24, description: "ترکیب ۷۰٪ عربیکا و ۳۰٪ روبوستا برای اسپرسو و موکاپات؛ کرمای پایدار و بادی سنگین.", specs: [["نت‌های طعم", "شکلات تلخ، کارامل"], ["درجهٔ رست", "متوسط تا تیره"], ["وزن", "۲۵۰ گرم"]] },
    { category: "قهوه", name: "عربیکا اتیوپی", price: 920000, stock: 12, description: "تک‌خاستگاه با رست روشن؛ اسیدیتهٔ روشن و رایحهٔ گل‌دار برای دم‌آوری دستی.", specs: [["نت‌های طعم", "گل یاس، لیمو"], ["درجهٔ رست", "روشن"], ["وزن", "۲۵۰ گرم"]] },
    { category: "قهوه", name: "عربیکا برزیل", price: 820000, stock: 9, description: "تک‌خاستگاه با رست متوسط؛ شیرینی ملایم و بادی متعادل.", specs: [["نت‌های طعم", "فندق، کاکائو"], ["درجهٔ رست", "متوسط"], ["وزن", "۲۵۰ گرم"]] },
    { category: "قهوه", name: "قهوهٔ ترک", price: 480000, stock: 30, description: "آسیاب پودری برای قهوه‌جوش و دم‌آوری سنتی.", specs: [["نت‌های طعم", "ادویه، شکلات"], ["درجهٔ رست", "تیره"], ["وزن", "۲۵۰ گرم"]] },
    { category: "ابزار دم‌آوری", name: "موکاپات سه‌کاپ", price: 1450000, stock: 6, description: "قهوه‌جوش آلومینیومی برای اسپرسوی خانگی روی گاز.", specs: [["گنجایش", "۳ فنجان"], ["جنس", "آلومینیوم"]] },
    { category: "آسیاب قهوه", name: "آسیاب دستی", price: 2350000, stock: 4, description: "آسیاب دستی با تیغهٔ فولادی و تنظیم درجهٔ آسیاب از پودری تا درشت.", specs: [["تیغه", "فولاد ضدزنگ"], ["ظرفیت", "۳۰ گرم"]] },
    { category: "ابزار دم‌آوری", name: "دریپر سرامیکی", price: 590000, stock: 0, description: "دریپر مخروطی برای دم‌آوری دستی یک یا دو فنجان.", specs: [["جنس", "سرامیک"], ["مناسب", "۱ تا ۲ فنجان"]] },
    { category: "لوازم سرو", name: "فنجان و نعلبکی", price: 320000, stock: 15, description: "فنجان سرامیکی لعاب‌دار برای کاپوچینو و لاته.", specs: [["گنجایش", "۲۰۰ میلی‌لیتر"], ["جنس", "سرامیک"]] },
  ],
};

/** Sofreh v6: beans first (every coffee states its notes, roast and weight), then the tools to brew and the cups to serve them in. */
const SOFREH_CLOTH: Shop = {
  name: "قهوه‌سرای سفره",
  products: [
    { category: "دانهٔ قهوه", name: "ترکیب روزانه", price: 690000, compareAt: 760000, stock: 24, description: "ترکیب عربیکا و روبوستا با کرمای پایدار؛ برای اسپرسو، موکاپات و فنجان اول صبح.", specs: [["نت‌های طعم", "فندق، کارامل"], ["درجهٔ رست", "متوسط"], ["وزن", "۲۵۰ گرم"]] },
    { category: "دانهٔ قهوه", name: "اتیوپی یرگاچف", price: 920000, stock: 12, description: "تک‌خاستگاه با رست روشن؛ عطر گل و اسیدیتهٔ شفاف، مناسب دریپر.", specs: [["نت‌های طعم", "یاس، لیمو"], ["درجهٔ رست", "روشن"], ["وزن", "۲۵۰ گرم"]] },
    { category: "دانهٔ قهوه", name: "برزیل سانتوس", price: 820000, stock: 9, description: "تک‌خاستگاه با شیرینی ملایم و بادی گرد؛ با شیر هم طعمش می‌ماند.", specs: [["نت‌های طعم", "کاکائو، بادام"], ["درجهٔ رست", "متوسط تا تیره"], ["وزن", "۲۵۰ گرم"]] },
    { category: "دانهٔ قهوه", name: "اسپرسو تیره", price: 1280000, stock: 30, description: "رست تیره و بادی سنگین برای کسانی که قهوهٔ پررنگ می‌خواهند.", specs: [["نت‌های طعم", "شکلات تلخ، ادویه"], ["درجهٔ رست", "تیره"], ["وزن", "۵۰۰ گرم"]] },
    { category: "دم‌آوری", name: "دریپر شیشه‌ای", price: 640000, stock: 7, description: "دریپر مخروطی شیشه‌ای با شیارهای بلند برای جریان یکنواخت آب.", specs: [["گنجایش", "۱ تا ۲ فنجان"], ["جنس", "شیشهٔ نسوز"]] },
    { category: "دم‌آوری", name: "کتری گردن‌باریک", price: 2350000, compareAt: 2600000, stock: 4, description: "کتری استیل با دهانهٔ باریک برای ریختن آرام و کنترل‌شدهٔ آب.", specs: [["گنجایش", "۹۰۰ میلی‌لیتر"], ["جنس", "استیل ضدزنگ"]] },
    { category: "فنجان و ماگ", name: "فنجان و نعلبکی", price: 420000, stock: 15, description: "فنجان سرامیکی لعاب‌دار با نعلبکی، برای کاپوچینو و لاته.", specs: [["گنجایش", "۱۸۰ میلی‌لیتر"], ["جنس", "سرامیک"]] },
    { category: "فنجان و ماگ", name: "ماگ سرامیکی", price: 285000, stock: 0, description: "ماگ لعاب‌دار با دستهٔ بزرگ برای قهوهٔ دمی.", specs: [["گنجایش", "۳۲۰ میلی‌لیتر"], ["جنس", "سرامیک"]] },
  ],
};

/** Bazaar v5: a dense general store needs several products per department and some discounts to show its shelves and price tags. */
const BAZAAR_STALL: Shop = {
  name: "بازار روز",
  products: [
    { category: "آشپزخانه", name: "ماگ سرامیکی", price: 285000, stock: 12, description: "ماگ سنگی لعاب‌دار با دستهٔ راحت، برای چای و قهوهٔ روزانه.", specs: [["جنس", "سرامیک لعاب‌دار"], ["گنجایش", "۳۲۰ میلی‌لیتر"]] },
    { category: "کالای دیجیتال", name: "هدفون بی‌سیم", price: 2450000, compareAt: 2890000, stock: 5, description: "هدفون دورگوشی با اتصال بی‌سیم و بالشتک‌های نرم.", specs: [["اتصال", "بلوتوث"], ["نوع", "دورگوشی"]] },
    { category: "کیف و اکسسوری", name: "کیف پارچه‌ای", price: 420000, stock: 0, description: "کیف پارچه‌ای زیتونی برای خرید روزمره.", specs: [["جنس", "کتان ضخیم"], ["رنگ", "زیتونی"]] },
    { category: "آشپزخانه", name: "کاسهٔ سرامیکی", price: 360000, compareAt: 450000, stock: 9, description: "کاسهٔ لعاب‌دار برای سرو روزمره.", specs: [["جنس", "سرامیک لعاب‌دار"], ["قطر", "۱۶ سانتی‌متر"]] },
    { category: "نوشت‌افزار", name: "دفتر جلدسخت", price: 190000, stock: 20, description: "دفتر خط‌دار با جلد مقاوم برای یادداشت.", specs: [["قطع", "رقعی"], ["نوع برگه", "خط‌دار"]] },
    { category: "دکور خانه", name: "ساعت رومیزی", price: 590000, compareAt: 690000, stock: 8, description: "ساعت جمع‌وجور برای میز کار.", specs: [["بدنه", "فلز"], ["نمایش", "عقربه‌ای"]] },
    { category: "آشپزخانه", name: "کتری استیل", price: 1840000, stock: 4, description: "کتری لوله‌باریک برای چای و دم‌نوش.", specs: [["جنس", "استیل"], ["گنجایش", "۱ لیتر"]] },
    { category: "کالای دیجیتال", name: "ماوس بی‌سیم", price: 780000, stock: 11, description: "ماوس سبک و خوش‌دست برای کار روزانه.", specs: [["اتصال", "بی‌سیم"], ["رنگ", "مشکی"]] },
  ],
};

/** Circuit v5: every product carries four specs with the same labels inside a department, so rows and the comparison table read well. */
const CIRCUIT_SHEET: Shop = {
  name: "مدار دیجیتال",
  products: [
    { category: "لپ‌تاپ", name: "لپ‌تاپ ۱۴ اینچی", price: 38900000, compareAt: 41500000, stock: 6, description: "لپ‌تاپ سبک با بدنهٔ آلومینیومی برای کار و مطالعه.", specs: [["نمایشگر", "۱۴ اینچ"], ["رم", "۱۶ گیگابایت"], ["حافظه", "۵۱۲ گیگابایت"], ["وزن", "۱٫۳ کیلوگرم"]] },
    { category: "صوتی", name: "ایرباد بی‌سیم", price: 2850000, stock: 14, description: "ایرباد سبک با کیس شارژ جمع‌وجور.", specs: [["پخش موسیقی", "۶ ساعت"], ["با کیس", "۲۴ ساعت"], ["اتصال", "بلوتوث ۵٫۳"], ["شارژ", "USB-C"]] },
    { category: "لوازم جانبی", name: "هاب USB-C", price: 1590000, stock: 0, description: "هاب چنددرگاهی برای اتصال نمایشگر، ماوس و حافظه.", specs: [["درگاه", "۵ عدد"], ["خروجی تصویر", "HDMI"], ["اتصال", "USB-C"], ["بدنه", "آلومینیوم"]] },
    { category: "موبایل", name: "گوشی هوشمند آبی", price: 16800000, compareAt: 17900000, stock: 5, description: "گوشی با بدنهٔ مات و نمایشگر بزرگ.", specs: [["نمایشگر", "۶٫۱ اینچ"], ["حافظه", "۱۲۸ گیگابایت"], ["رم", "۶ گیگابایت"], ["دوربین", "۴۸ مگاپیکسل"]] },
    { category: "لوازم جانبی", name: "کیبورد مکانیکی", price: 3200000, stock: 9, description: "کیبورد مکانیکی برای تایپ و بازی.", specs: [["چیدمان", "۷۵ درصد"], ["کلید", "۸۴ عدد"], ["اتصال", "USB-C"], ["بدنه", "پلاستیک"]] },
    { category: "لوازم جانبی", name: "ماوس گیمینگ سبک", price: 1420000, stock: 11, description: "ماوس خوش‌دست با حسگر دقیق.", specs: [["وزن", "۶۳ گرم"], ["کلید", "۵ عدد"], ["اتصال", "بی‌سیم"], ["بدنه", "پلاستیک"]] },
    { category: "لپ‌تاپ", name: "لپ‌تاپ ۱۶ اینچی", price: 52400000, stock: 3, description: "صفحهٔ بزرگ‌تر و حافظهٔ بیشتر برای طراحی و تدوین.", specs: [["نمایشگر", "۱۶ اینچ"], ["رم", "۱۶ گیگابایت"], ["حافظه", "۱۰۲۴ گیگابایت"], ["وزن", "۱٫۹ کیلوگرم"]] },
    { category: "موبایل", name: "گوشی هوشمند سبز", price: 21300000, stock: 7, description: "همان بدنهٔ مات با حافظهٔ دو برابر.", specs: [["نمایشگر", "۶٫۱ اینچ"], ["حافظه", "۲۵۶ گیگابایت"], ["رم", "۸ گیگابایت"], ["دوربین", "۴۸ مگاپیکسل"]] },
  ],
};

/** Sormeh v5: two products per need, so the category words and the related products have something to show. */
const SORMEH_KOHL: Shop = {
  name: "استودیو سُرمه",
  products: [
    { category: "عطر", name: "ادوپرفیوم گل‌های بهاری", price: 1980000, stock: 12, description: "رایحه‌ای لطیف با نت‌های گل سفید و چوب صندل.", specs: [["حجم", "۵۰ میلی‌لیتر"], ["خانوادهٔ بویایی", "گلی"], ["نت آغازین", "شکوفهٔ پرتقال"], ["نت پایانی", "چوب صندل"]] },
    { category: "لب", name: "رژ لب مخملی", price: 460000, stock: 9, description: "رنگ سرخ کلاسیک با پوشش مات و بافت سبک.", specs: [["رنگ", "سرخ کلاسیک"], ["پوشش", "مات"], ["وزن", "۳٫۵ گرم"]] },
    { category: "مراقبت پوست", name: "کرم مرطوب‌کننده", price: 680000, compareAt: 760000, stock: 7, description: "کرم سبک برای رطوبت‌رسانی روزانه.", specs: [["حجم", "۵۰ میلی‌لیتر"], ["بافت", "کرمی سبک"], ["زمان مصرف", "صبح و شب"]] },
    { category: "مراقبت پوست", name: "سرم صورت", price: 740000, stock: 6, description: "چند قطره پیش از کرم؛ سبک است و زود جذب می‌شود.", specs: [["حجم", "۳۰ میلی‌لیتر"], ["بافت", "روغنی سبک"], ["زمان مصرف", "شب"], ["ترتیب مصرف", "پیش از کرم"]] },
    { category: "چشم و گونه", name: "ریمل حجم‌دهنده", price: 380000, stock: 14, description: "برس متراکم برای پوشش یک‌دست مژه‌ها.", specs: [["رنگ", "قهوه‌ای تیره"], ["برس", "متراکم"], ["حجم", "۱۰ میلی‌لیتر"]] },
    { category: "چشم و گونه", name: "پالت رژگونه", price: 575000, stock: 0, description: "چهار رنگ هماهنگ، از هلویی تا گل‌بهی.", specs: [["رنگ", "۴ رنگ"], ["پوشش", "نیمه‌مات"], ["وزن", "۱۲ گرم"]] },
    { category: "لب", name: "رژ لب ارغوانی", price: 460000, stock: 11, description: "همان بافت مخملی، با رنگی پررنگ برای عصر.", specs: [["رنگ", "ارغوانی"], ["پوشش", "مات"], ["وزن", "۳٫۵ گرم"]] },
    { category: "عطر", name: "ادوپرفیوم باغ سبز", price: 2150000, stock: 5, description: "رایحه‌ای خنک با نت‌های برگ چای و ترنج.", specs: [["حجم", "۵۰ میلی‌لیتر"], ["خانوادهٔ بویایی", "سبز و خنک"], ["نت آغازین", "ترنج"], ["نت پایانی", "برگ چای"]] },
  ],
};

/** Dookht v5: four departments of two, so "one complete outfit" can take a piece from each. */
const DOOKHT_ISSUE: Shop = {
  name: "خانهٔ دوخت",
  products: [
    { category: "کت و بارانی", name: "بارانی کمربنددار", price: 3490000, stock: 12, description: "بارانی کرم با کمربند قابل تنظیم و برش آزاد.", specs: [["جنس", "گاباردین"], ["برش", "آزاد"], ["آستر", "دارد"], ["شست‌وشو", "خشک‌شویی"]] },
    { category: "بافت و پیراهن", name: "پلیور یقه‌گرد", price: 1450000, compareAt: 1750000, stock: 7, description: "پلیور نرم با یقهٔ گرد و بافت درشت.", specs: [["جنس", "پنبه و پشم"], ["برش", "راحت"], ["شست‌وشو", "با دست"]] },
    { category: "بافت و پیراهن", name: "پیراهن کتان", price: 1690000, stock: 9, description: "پیراهن سبک کتانی برای پوشش روزمره.", specs: [["جنس", "کتان"], ["برش", "راسته"], ["شست‌وشو", "ماشین، ۳۰ درجه"]] },
    { category: "شلوار", name: "جین راسته", price: 1950000, stock: 10, description: "شلوار جین با برش راسته و فاق متوسط.", specs: [["جنس", "دنیم"], ["برش", "راسته"], ["فاق", "متوسط"]] },
    { category: "کیف و کفش", name: "کیف دوشی چرمی", price: 2490000, stock: 0, description: "کیف دوشی با بند قابل تنظیم و سگک برنجی.", specs: [["جنس", "چرم طبیعی"], ["بند", "قابل تنظیم"], ["ابعاد", "۲۴ در ۱۸ سانتی‌متر"]] },
    { category: "کیف و کفش", name: "کتانی جیر روشن", price: 2750000, stock: 8, description: "کتانی سبک با رویهٔ جیر و کفی نرم.", specs: [["رویه", "جیر"], ["زیره", "لاستیک"], ["رنگ", "خاکی روشن"]] },
    { category: "شلوار", name: "جین مشکی", price: 1980000, stock: 6, description: "همان برش راسته، با رنگ مشکی شسته.", specs: [["جنس", "دنیم"], ["برش", "راسته"], ["رنگ", "مشکی شسته"]] },
    { category: "کت و بارانی", name: "بارانی سبز", price: 3590000, stock: 4, description: "بارانی دو ردیف دکمه به رنگ سبز ملایم.", specs: [["جنس", "گاباردین"], ["برش", "آزاد"], ["رنگ", "سبز ملایم"]] },
  ],
};

/** Arcade v5: departments are platforms, and every code carries the facts a buyer checks first (platform, region, amount or duration). */
const ARCADE_TICKET: Shop = {
  name: "آرکید دیجیتال",
  products: [
    { category: "کنسول", name: "گیفت‌کارت کنسول، ۲۰ دلاری", price: 2450000, stock: 12, description: "اعتبار خرید برای فروشگاه کنسول. فقط روی حسابی فعال می‌شود که ریجنش با ریجن کارت یکی باشد.", specs: [["پلتفرم", "کنسول"], ["ریجن", "آمریکا"], ["اعتبار", "۲۰ دلار"], ["نوع", "کد دیجیتال"]] },
    { category: "کنسول", name: "اشتراک کنسول، یک‌ماهه", price: 690000, compareAt: 820000, stock: 9, description: "دسترسی یک‌ماهه به بازی آنلاین و کتابخانهٔ ماهانه، از روزی که کد را فعال کنید.", specs: [["پلتفرم", "کنسول"], ["ریجن", "ترکیه"], ["مدت", "یک ماه"], ["نوع", "اشتراک"]] },
    { category: "موبایل", name: "بستهٔ آیتم بازی موبایل", price: 295000, stock: 0, description: "بستهٔ آیتم‌های داخل بازی که با شناسهٔ بازیکن فعال می‌شود.", specs: [["پلتفرم", "موبایل"], ["ریجن", "همهٔ ریجن‌ها"], ["نوع", "محتوای بازی"]] },
    { category: "کامپیوتر", name: "نسخهٔ دیجیتال بازی", price: 935000, stock: 6, description: "نسخهٔ کامل بازی برای کامپیوتر؛ کد را در لانچر وارد و بازی را دانلود کنید.", specs: [["پلتفرم", "کامپیوتر"], ["ریجن", "اروپا"], ["حجم دانلود", "۶۰ گیگابایت"], ["نوع", "کد دیجیتال"]] },
    { category: "کامپیوتر", name: "اشتراک کامپیوتر، سه‌ماهه", price: 1670000, stock: 4, description: "سه ماه دسترسی به کتابخانهٔ بازی‌های کامپیوتر.", specs: [["پلتفرم", "کامپیوتر"], ["ریجن", "همهٔ ریجن‌ها"], ["مدت", "سه ماه"], ["نوع", "اشتراک"]] },
    { category: "کارت هدیه", name: "کارت هدیهٔ یک میلیونی", price: 1000000, stock: 20, description: "اعتبار خرید از همین فروشگاه، برای وقتی که نمی‌دانید دوستتان چه بازی می‌کند.", specs: [["اعتبار", "۱ میلیون تومان"], ["کاربرد", "همهٔ کالاها"], ["نوع", "کارت هدیه"]] },
    { category: "کامپیوتر", name: "گیفت‌کارت کامپیوتر، ۱۰ دلاری", price: 1240000, compareAt: 1350000, stock: 15, description: "اعتبار کیف پول برای خرید بازی کامپیوتر.", specs: [["پلتفرم", "کامپیوتر"], ["ریجن", "آمریکا"], ["اعتبار", "۱۰ دلار"], ["نوع", "کد دیجیتال"]] },
    { category: "موبایل", name: "اشتراک موبایل، یک‌ماهه", price: 380000, stock: 8, description: "یک ماه بازی موبایل بدون تبلیغ.", specs: [["پلتفرم", "موبایل"], ["ریجن", "همهٔ ریجن‌ها"], ["مدت", "یک ماه"], ["نوع", "اشتراک"]] },
  ],
};

/** Golkhaneh v5: departments are occasions; a bouquet says how long it lasts, a plant what it needs. */
const GOLKHANEH_GLASS: Shop = {
  name: "گلخانهٔ بهار",
  products: [
    { category: "تولد", name: "دسته‌گل رز هلویی", price: 1290000, stock: 12, description: "دوازده شاخه رز هلویی با برگ اکالیپتوس و روبان ساتن.", specs: [["گل‌ها", "رز، اکالیپتوس"], ["اندازه", "۱۲ شاخه"], ["ماندگاری در گلدان", "۵ تا ۷ روز"]] },
    { category: "تشکر", name: "باکس گل فصل", price: 1680000, compareAt: 1850000, stock: 5, description: "ادریسی صورتی و رز سفید در جعبهٔ مقوایی با روبان؛ گلدان لازم ندارد.", specs: [["گل‌ها", "ادریسی، رز"], ["اندازه", "جعبهٔ ۲۵ سانتی‌متری"], ["ماندگاری", "۴ تا ۶ روز"]] },
    { category: "خانهٔ نو", name: "گلدان مونسترا", price: 540000, stock: 7, description: "گیاه برگ‌درشت و کم‌توقع با گلدان سرامیکی، برای گوشهٔ روشن خانه.", specs: [["نور", "غیرمستقیم"], ["آبیاری", "هفته‌ای یک بار"], ["ارتفاع", "۵۰ سانتی‌متر"]] },
    { category: "عاشقانه", name: "لالهٔ صورتی", price: 980000, stock: 9, description: "ده شاخه لالهٔ صورتی در کاغذ مات؛ غنچه‌ها در گلدان باز می‌شوند.", specs: [["گل‌ها", "لاله"], ["اندازه", "۱۰ شاخه"], ["ماندگاری در گلدان", "۴ تا ۶ روز"]] },
    { category: "خانهٔ نو", name: "ارکیدهٔ سفید", price: 1450000, stock: 0, description: "ارکیدهٔ دوشاخه با گلدان سفید؛ گل‌هایش چند هفته می‌مانند.", specs: [["نور", "غیرمستقیم"], ["آبیاری", "هر ده روز"], ["ارتفاع", "۶۰ سانتی‌متر"]] },
    { category: "تشکر", name: "دسته‌گل ادریسی آبی", price: 1120000, stock: 6, description: "ادریسی آبی در کاغذ مات و روبان هم‌رنگ.", specs: [["گل‌ها", "ادریسی"], ["اندازه", "۵ شاخه"], ["ماندگاری در گلدان", "۵ تا ۷ روز"]] },
    { category: "عاشقانه", name: "دسته‌گل رز قرمز", price: 1390000, stock: 15, description: "دوازده شاخه رز قرمز با برگ اکالیپتوس و روبان زرشکی.", specs: [["گل‌ها", "رز، اکالیپتوس"], ["اندازه", "۱۲ شاخه"], ["ماندگاری در گلدان", "۵ تا ۷ روز"]] },
    { category: "تولد", name: "لالهٔ زرد", price: 890000, compareAt: 980000, stock: 8, description: "ده شاخه لالهٔ زرد در کاغذ شیری؛ روشن و سبک.", specs: [["گل‌ها", "لاله"], ["اندازه", "۱۰ شاخه"], ["ماندگاری در گلدان", "۴ تا ۶ روز"]] },
  ],
};

/** The shops of the version 5 themes: several products per department, instead of one department per product. */
const V5_SHOPS: Partial<Record<string, Shop>> = { sofreh: SOFREH_SHOP, bazaar: BAZAAR_STALL, circuit: CIRCUIT_SHEET, sormeh: SORMEH_KOHL, dookht: DOOKHT_ISSUE, arcade: ARCADE_TICKET, golkhaneh: GOLKHANEH_GLASS };

export function loadThemeDemo(key: string, version?: number) {
  if (!Object.hasOwn(DEMOS, key)) return null;
  const demoKey = key as keyof typeof DEMOS;
  const demo = DEMOS[demoKey];
  const definition = TEMPLATE_DEFINITIONS.findLast((item) => item.key === key && (version === undefined || item.version === version));
  if (!definition) return null;

  const shop = definition.version < 5 ? null : demoKey === "sofreh" && definition.version >= 6 ? SOFREH_CLOTH : V5_SHOPS[demoKey] ?? null;
  const filePrefix = shop === SOFREH_SHOP ? "sofreh-shop" : shop === SOFREH_CLOTH ? "sofreh-menu" : key;
  // a hero that fills the page needs the large photo
  const cover = { file: "dookht-cover.webp", width: 1440, height: 960 };
  // a tall window needs a tall bunch, not the wide banner
  const banner = shop === DOOKHT_ISSUE ? cover : shop === GOLKHANEH_GLASS ? { file: "golkhaneh.webp", width: 440, height: 440 } : (shop || (definition.version === 4 && demoKey !== "sofreh"))
    ? { file: `${key}-hero.webp`, width: 620, height: 305 }
    : demoKey === "dookht" ? cover : { file: `${key}.webp`, width: 440, height: 440 };
  const image = { key: `stores/demo/${"0".repeat(32)}.webp`, width: banner.width, height: banner.height };
  const entries = shop
    ? shop.products
    : demo.products.map(([category, name, price], i) => ({ category, name, price, description: descriptions[demoKey][i] ?? "" })).concat(definition.version >= 4 ? extendedProducts[demoKey].map(([category, name, price, description]) => ({ category, name, price, description })) : []);
  // media keys: 32 hex characters (one digit repeated for products 1..9)
  const productImages = entries.map((_, i) => i + 1).map((index) => ({ key: `stores/demo/${String(index).repeat(32)}.webp`, width: 480, height: 480 }));
  const categoryNames = shop ? [...new Set(entries.map((item) => item.category))] : entries.map((item) => item.category);
  const categories = categoryNames.map((name, i) => ({ id: `category-${i + 1}`, slug: `category-${i + 1}`, name }));
  const products = entries.map(({ name, price, description }, i) => ({
    id: `product-${i + 1}`,
    slug: `product-${i + 1}`,
    name,
    price,
    ...(shop?.products[i]!.compareAt ? { compareAtPrice: shop.products[i]!.compareAt } : {}),
    stockQuantity: shop ? shop.products[i]!.stock : [12, 3, 0, 6, 2, 8][i],
    categoryId: shop ? categories[categoryNames.indexOf(entries[i]!.category)]!.id : categories[i]!.id,
    image: productImages[i],
    description,
    specs: (shop ? shop.products[i]!.specs : extraSpecs[demoKey]?.[i] ?? []).map(([label, value]) => ({ label, value })),
  }));
  // Reserve distinct demo keys so starter media stays independent of the product catalog.
  const campaign = { key: `stores/demo/${"a".repeat(32)}.webp`, width: 306, height: 306 };
  const story = { key: `stores/demo/${"b".repeat(32)}.webp`, width: 306, height: 306 };
  const action = { key: `stores/demo/${"c".repeat(32)}.webp`, width: 490, height: 242 };
  const images = {
    "hero-art": image,
    ...(definition.version >= 4 && {
      "campaign-art": campaign,
      "story-art": story,
      "action-art": action,
    }),
  };
  const pages = definition.pages.map((page, position) => ({
    ...page,
    position,
    sections: page.sections.map((section) => {
      if (section.type === "hero") return { ...section, props: { ...section.props, imageId: "hero-art" } };
      if (definition.version < 4) return section;
      if (section.type === demoKey + ".campaign") return { ...section, props: { ...section.props, imageId: "campaign-art" } };
      if (section.type === "imageText") return { ...section, props: { ...section.props, imageId: "story-art" } };
      return section;
    }),
  }));

  return {
    definition,
    data: storefrontDataSchema.parse({
      schemaVersion: 1,
      template: { key, version: definition.version },
      store: {
        name: shop ? shop.name : demo.name,
        direction: definition.settings.direction,
        primaryColor: definition.settings.primaryColor,
        contact: definition.settings.contact,
        social: definition.settings.social,
        typography: definition.settings.typography,
        ...(key === "bazaar" ? { description: "کالاهای کاربردی برای خانه، کار و خرید روزمره." } : {}),
      },
      pages,
      categories,
      products,
      images,
    }),
    mediaUrl: (mediaKey: string) => {
      if (mediaKey === image.key) return `/theme-demos/${banner.file}`;
      if (mediaKey === campaign.key) return `/theme-demos/${key}-campaign.webp`;
      if (mediaKey === story.key) return `/theme-demos/${key}-story.webp`;
      if (mediaKey === action.key) return `/theme-demos/${key}-action.webp`;
      const productIndex = productImages.findIndex((item) => item.key === mediaKey);
      return productIndex >= 0 ? `/theme-demos/${filePrefix}-product-${productIndex + 1}.webp` : null;
    },
  };
}

export { loadThemeDemo } from "@store-builder/shared/templates/demo";
import { loadThemeDemo as load } from "@store-builder/shared/templates/demo";

// Keep illustrative support content on the public demo route only.
export function loadPublicDemo(...args: Parameters<typeof load>) {
  const demo = load(...args);
  if (!demo || demo.definition.version < 4) return demo;
  const store = demo.data.store;
  // sofreh (header) and golkhaneh (message card) take orders on WhatsApp, so their samples need numbers (all zeros, plainly not a real shop)
  const orders = (demo.definition.key === "sofreh" && demo.definition.version >= 6) || (demo.definition.key === "golkhaneh" && demo.definition.version >= 5);
  // version 5 of these themes (6 of sofreh) has no comparison on the product page: their help text must not promise one
  const compares = !(["bazaar", "circuit", "sormeh", "dookht", "arcade", "golkhaneh"].includes(demo.definition.key) && demo.definition.version >= 5) && demo.definition.version < 6;
  return { ...demo, data: { ...demo.data, store: {
    ...store,
    ...(orders && { social: { ...store.social, whatsapp: "+98 912 000 0000" } }),
    contact: { ...store.contact, ...(orders && { phone: "۰۲۱-۰۰۰۰۰۰۰۰" }), email: store.contact.email || "shop@example.com", address: store.contact.address || "نشانی نمونه، تهران، خیابان بهار" },
    infoPages: { ...store.infoPages, faq: store.infoPages?.faq || [
      "## چطور محصول دلخواهم را پیدا کنم؟",
      "در فروشگاه، دستهٔ مورد نظر را انتخاب کنید. با تعیین بازهٔ قیمت یا انتخاب کالاهای موجود می‌توانید نتایج را محدود کنید.",
      "## مشخصات کالاها را کجا ببینم؟",
      compares
        ? "صفحهٔ محصول را باز کنید. در بخش مقایسه می‌توانید قیمت و مشخصات ثبت‌شدهٔ چند محصول را کنار هم ببینید."
        : "صفحهٔ محصول را باز کنید. قیمت، موجودی و مشخصات کامل هر کالا در همان صفحه آمده است.",
      "## چطور با فروشگاه تماس بگیرم؟",
      "در صفحهٔ تماس با ما، راه‌های ارتباطی فروشگاه را می‌بینید."
    ].join("\n") },
  } } };
}

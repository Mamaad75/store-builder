import { listUrl } from "@store-builder/shared/templates/engine/listing";
import { Art } from "./kit/primitives";
import { Icon } from "./kit/icons";
import type { RenderContext } from "./types";
import s from "./landing.module.css";

const labels: Record<string, string> = {
  bazaar: "بازارگردی", circuit: "تجهیزات و دستگاه‌ها", arcade: "انتخاب پلتفرم",
  sofreh: "از منوی کافه", golkhaneh: "بهانه‌ای برای هدیه", khaneh: "برای خانه",
  dookht: "مرور مجموعه‌ها", sormeh: "ویترین زیبایی",
};

export function HomeDirectory({ ctx }: { ctx: RenderContext }) {
  const { template, categories, products } = ctx.data;
  if (template.version !== 4 || ctx.page.type !== "HOME") return null;
  const picks = categories.slice(0, 6);
  return (
    <section className={s.directory} aria-label="دسترسی سریع">
      <div>
        <h2>{labels[template.key]}</h2>
        <a href="#store-top">بالای صفحه <Icon name="chevron" size={18} /></a>
      </div>
      {picks.length > 0 && (
        <nav aria-label="انتخاب سریع دسته">
          {picks.map((category) => {
            const photo = products.find((p) => p.categoryId === category.id && p.image);
            return (
              <a key={category.id} href={listUrl(ctx, { category: category.slug })}>
                {photo && <span><Art ctx={ctx} product={photo} /></span>}
                {category.name}
              </a>
            );
          })}
        </nav>
      )}
    </section>
  );
}

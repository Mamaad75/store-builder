import { connection } from "next/server";

/**
 * A fixed notice on every page when this deployment is the TEST environment (APP_ENV=staging; ADR 0005 D-19, roadmap M3 "staging banner";
 * owner decision 2026-12-07: every page, the dashboard included). Read at request time (`connection()`), so the same image shows it on
 * staging and never on production. No JavaScript; text, not colour alone, says what it is.
 */
export default async function EnvironmentBanner() {
  await connection();
  if (process.env.APP_ENV !== "staging") return null;
  return (
    <div
      role="note"
      aria-label="محیط آزمایشی"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 2147483000,
        background: "#ffd54f",
        color: "#1a1a1a",
        borderBottom: "2px solid #8a6d00",
        padding: "6px 16px",
        fontFamily: "Vazirmatn Variable, Tahoma, sans-serif",
        fontSize: 14,
        fontWeight: 700,
        textAlign: "center",
        lineHeight: 1.6,
      }}
    >
      محیط آزمایشی: این سایت واقعی نیست؛ سفارش‌ها و پرداخت‌ها آزمایشی‌اند.
    </div>
  );
}

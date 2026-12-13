import { Icon } from "@/templates/kit/icons";
import s from "./shop.module.css";

const steps = [
  ["bag", "سبد خرید"],
  ["pin", "نشانی"],
  ["card", "ارسال و پرداخت"],
] as const;

export function PurchaseHeader({ stage }: { stage: number }) {
  return (
    <header className={s.journey}>
      <h1>{stage === 0 ? "سبد خرید" : "تکمیل خرید"}</h1>
      <ol aria-label="مراحل خرید">
        {steps.map(([icon, label], index) => (
          <li key={icon} aria-current={index === stage ? "step" : undefined} data-done={index < stage}>
            <span><Icon name={index < stage ? "check" : icon} size={19} /></span>
            {index === 0 && stage > 0 ? <a href="/cart">{label}</a> : label}
          </li>
        ))}
      </ol>
    </header>
  );
}

export function LinePhoto({ src }: { src?: string }) {
  return (
    <span className={s.linePhoto} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" width={100} height={100} loading="lazy" decoding="async" /> : <Icon name="bag" />}
    </span>
  );
}

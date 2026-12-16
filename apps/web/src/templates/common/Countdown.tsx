"use client";

import { useSyncExternalStore } from "react";

/** One clock for every countdown on the page (one interval, whole seconds). */
let listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      listeners = new Set();
    }
  };
}
const nowSeconds = () => Math.floor(Date.now() / 1000);

const two = (n: number) => String(n).padStart(2, "0").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);

/** The parts left until `endsAt`: whole days and the "hh:mm:ss" clock (Persian digits); null once over. */
export function countdownParts(endsAt: string, nowSec: number): { days: number; clock: string } | null {
  const left = Math.max(0, Math.floor(Date.parse(endsAt) / 1000) - nowSec);
  if (left === 0) return null;
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  return { days: Math.floor(left / 86_400), clock: `${two(h)}:${two(m)}:${two(left % 60)}` };
}

/** "۲ روز و ۰۳:۱۴:۰۵" (the days read right to left, the clock isolated left to right); nothing on the server, "پایان یافت" once over. */
export function countdownText(endsAt: string, nowSec: number): string {
  const p = countdownParts(endsAt, nowSec);
  if (!p) return "پایان یافت";
  return `${p.days > 0 ? `${p.days.toLocaleString("fa-IR")} روز و ` : ""}${p.clock}`;
}

export default function Countdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, nowSeconds, () => null);
  if (now === null) return <span className={className} />;
  const p = countdownParts(endsAt, now);
  return (
    <span className={className} dir="rtl" role="timer" aria-label={`زمان باقی‌مانده ${countdownText(endsAt, now)}`} style={{ fontVariantNumeric: "tabular-nums" }}>
      {!p ? "پایان یافت" : (
        <>
          {p.days > 0 && <span aria-hidden>{p.days.toLocaleString("fa-IR")} روز و </span>}
          <bdi dir="ltr" aria-hidden>{p.clock}</bdi>
        </>
      )}
    </span>
  );
}

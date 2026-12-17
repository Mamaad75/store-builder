"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import t from "./autotrack.module.css";

/**
 * A row of cards that slides by itself, one card at a time, and starts over at the end (a loop). It pauses while the pointer is over
 * it, while it has keyboard focus, for a while after a touch, when it is off screen or the tab is hidden; it does not move at all for
 * people who ask for reduced motion. Arrows move it by hand; swiping and scrolling still work. Without script it is a plain scrolling row.
 */
export default function AutoTrack({ children, className, label, interval = 3800 }: { children: ReactNode; className?: string; label: string; interval?: number }) {
  const ref = useRef<HTMLUListElement>(null);
  const paused = useRef(false);
  const visible = useRef(true);
  const touchedAt = useRef(0);
  const [scrollable, setScrollable] = useState(false);

  const step = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const first = el.children[0] as HTMLElement | undefined;
    const gap = parseFloat(getComputedStyle(el).columnGap || "0") || 0;
    const width = (first?.getBoundingClientRect().width ?? el.clientWidth * 0.8) + gap;
    const rtl = getComputedStyle(el).direction === "rtl";
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    if (dir === 1 && pos >= max - 4) return el.scrollTo({ left: 0, behavior: "smooth" }); // the end: back to the start
    if (dir === -1 && pos <= 4) return el.scrollTo({ left: rtl ? -max : max, behavior: "smooth" }); // the start: to the end
    el.scrollBy({ left: (rtl ? -1 : 1) * dir * width, behavior: "smooth" });
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScrollable(el.scrollWidth - el.clientWidth > 8);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => { visible.current = !!e?.isIntersecting; }, { threshold: 0.3 });
    io.observe(el);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = reduce ? null : window.setInterval(() => {
      if (paused.current || !visible.current || document.hidden || Date.now() - touchedAt.current < 8000) return;
      if (el.scrollWidth - el.clientWidth > 8) step(1);
    }, interval);
    return () => { ro.disconnect(); io.disconnect(); if (timer) window.clearInterval(timer); };
  }, [interval]);

  return (
    <div className={t.wrap} onPointerEnter={() => { paused.current = true; }} onPointerLeave={() => { paused.current = false; }}
      onFocus={() => { paused.current = true; }} onBlur={() => { paused.current = false; }} onTouchStart={() => { touchedAt.current = Date.now(); }}>
      <ul ref={ref} className={`${className ?? ""} ${t.track}`} aria-label={label}>{children}</ul>
      {scrollable && (
        <>
          <button type="button" className={`${t.arrow} ${t.prev}`} onClick={() => step(-1)} aria-label={`قبلی: ${label}`}>‹</button>
          <button type="button" className={`${t.arrow} ${t.next}`} onClick={() => step(1)} aria-label={`بعدی: ${label}`}>›</button>
        </>
      )}
    </div>
  );
}

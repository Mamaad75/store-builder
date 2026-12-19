"use client";

import { useEffect, useRef, useState } from "react";
import { OCCASION_INFO, prizeText } from "@store-builder/shared/modules/campaigns/display";
import type { PublicWheel, SpinResult } from "@store-builder/shared/modules/campaigns/campaigns";
import { getWheel, problemText, spinWheel } from "@/client/shop";
import s from "./campaigns.module.css";
import WheelSvg from "./WheelSvg";

const SPIN_MS = 5200;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The rotation (degrees) that brings the middle of slice `i` of `n` under the pointer at the top, after `turns` full turns. */
export function landingRotation(i: number, n: number, turns: number): number {
  const slice = 360 / n;
  return turns * 360 + (360 - (i + 0.5) * slice);
}

/**
 * The store's prize wheel on every page of its host: a floating button, then a dialog with the wheel. The SERVER draws the prize; the
 * animation only shows where it landed. A shopper who is not signed in is sent to sign in first (the code is bound to their account).
 */
export default function WheelLauncher() {
  const [wheel, setWheel] = useState<PublicWheel | null>(null);
  const [open, setOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    getWheel()
      .then((r) => {
        if (!alive || !r.wheel) return;
        setWheel(r.wheel);
        if (r.wheel.mine) {
          setResult(r.wheel.mine);
          setRotation(landingRotation(r.wheel.mine.segment, r.wheel.segments.length, 0));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !spinning && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, spinning]);

  if (!wheel) return null;
  const o = OCCASION_INFO[wheel.occasion];
  const n = wheel.segments.length;
  const shown = result && !spinning ? result : null;

  async function spin() {
    if (!wheel) return;
    setError(null);
    setSpinning(true);
    try {
      const r = await spinWheel();
      const quick = reducedMotion();
      setRotation(landingRotation(r.segment, n, quick ? 1 : 7) + Math.floor(rotation / 360) * 360);
      await new Promise((res) => setTimeout(res, quick ? 400 : SPIN_MS));
      setResult(r);
      setWheel({ ...wheel, mine: r });
    } catch (e) {
      setError(problemText(e));
    } finally {
      setSpinning(false);
    }
  }

  const next = typeof window !== "undefined" ? window.location.pathname : "/";
  return (
    <>
      <button ref={launcherRef} type="button" className={s.launcher} style={{ background: o.bg, color: o.fg }} onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="wheel-launcher">
        <span aria-hidden className={s.launcherIcon}>🎡</span>
        گردونهٔ شانس
      </button>
      {open && (
        <div className={s.backdrop} onClick={(e) => e.target === e.currentTarget && !spinning && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="wheel-title" className={s.dialog} data-testid="wheel-dialog">
            <button
              ref={closeRef}
              type="button"
              className={s.close}
              aria-label="بستن"
              disabled={spinning}
              onClick={() => {
                setOpen(false);
                launcherRef.current?.focus();
              }}
            >
              ×
            </button>
            <p className={s.kicker} style={{ color: o.bg }}>{o.label}</p>
            <h2 id="wheel-title" className={s.wheelTitle}>{wheel.title}</h2>
            <div className={s.wheelBox}>
              <span className={s.pointer} aria-hidden />
              <WheelSvg
                slices={wheel.segments}
                rim={o.bg}
                rotation={rotation}
                className={s.wheel}
                style={{ transitionDuration: spinning ? `${reducedMotion() ? 400 : SPIN_MS}ms` : "0ms" }}
                label={`گردونه با ${n.toLocaleString("fa-IR")} بخش: ${wheel.segments.map((x) => x.label).join("، ")}`}
              />
            </div>

            <div aria-live="polite" className={s.wheelFoot}>
              {error && <p className={s.wheelError} role="alert">{error}</p>}
              {shown ? (
                shown.code ? (
                  <div className={s.prize} data-testid="wheel-prize">
                    <p className={s.prizeTitle}>🎉 برنده شدید: {prizeText(shown.prize, shown.value)}</p>
                    <div className={s.codeRow}>
                      <code className={s.code} dir="ltr">{shown.code}</code>
                      <button
                        type="button"
                        className={s.copy}
                        onClick={() => void navigator.clipboard?.writeText(shown.code!).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
                      >
                        {copied ? "کپی شد" : "کپی کد"}
                      </button>
                    </div>
                    <p className={s.note}>
                      این کد را هنگام پرداخت وارد کنید؛ فقط با همین حساب و یک‌بار قابل استفاده است
                      {shown.expiresAt ? `، تا ${new Date(shown.expiresAt).toLocaleDateString("fa-IR", { dateStyle: "long" })}` : ""}.
                      {wheel.minOrder ? ` حداقل سفارش: ${wheel.minOrder.toLocaleString("fa-IR")} تومان.` : ""}
                    </p>
                  </div>
                ) : (
                  <p className={s.prizeTitle} data-testid="wheel-prize">این بار پوچ! در دور بعدی گردونه دوباره شانس‌تان را امتحان کنید.</p>
                )
              ) : wheel.signedIn ? (
                <button type="button" className={s.spinBtn} style={{ background: o.bg, color: o.fg }} onClick={spin} disabled={spinning} data-testid="wheel-spin">
                  {spinning ? "در حال چرخش…" : "بچرخان!"}
                </button>
              ) : (
                <>
                  <p className={s.note}>برای چرخاندن گردونه و گرفتن جایزه، وارد حساب کاربری خود در این فروشگاه شوید.</p>
                  <a className={s.spinBtn} style={{ background: o.bg, color: o.fg }} href={`/account?next=${encodeURIComponent(next)}`}>
                    ورود / ثبت‌نام
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

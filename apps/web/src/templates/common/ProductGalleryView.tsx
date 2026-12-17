"use client";

import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import g from "./gallery.module.css";

export interface GalleryImage {
  src: string;
  srcSet?: string;
  sizes?: string;
  thumbSrcSet?: string;
  width?: number;
  height?: number;
  alt: string;
}

const fa = (n: number) => n.toLocaleString("fa-IR");

export default function ProductGalleryView({ images, name, className }: { images: GalleryImage[]; name: string; className?: string }) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const thumbs = useRef<HTMLUListElement>(null);
  const many = images.length > 1;
  const show = (i: number) => {
    const next = (i + images.length) % images.length;
    setIndex(next);
    thumbs.current?.children[next]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  };
  const current = images[index]!;
  // right-to-left page: the next image is to the left
  const onKey = (e: KeyboardEvent) => {
    if (!many) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); show(index + 1); }
    if (e.key === "ArrowRight") { e.preventDefault(); show(index - 1); }
  };
  const onTouchStart = (e: TouchEvent) => { touchX.current = e.touches[0]?.clientX ?? null; };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchX.current;
    const end = e.changedTouches[0]?.clientX;
    touchX.current = null;
    if (start === null || end === undefined || Math.abs(end - start) < 40) return;
    show(end < start ? index + 1 : index - 1);
  };
  return (
    <div className={`${g.gallery} ${className ?? ""}`}>
      <div className={g.stage} role="group" aria-roledescription="گالری تصویر" aria-label={`تصاویر ${name}`} tabIndex={many ? 0 : -1} onKeyDown={onKey} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={current.src} className={g.main} src={current.src} srcSet={current.srcSet} sizes={current.sizes} width={current.width} height={current.height} alt={current.alt} decoding="async" fetchPriority={index === 0 ? "high" : undefined} />
        {many && (
          <>
            <button type="button" className={`${g.arrow} ${g.prev}`} onClick={() => show(index - 1)} aria-label="تصویر قبلی">‹</button>
            <button type="button" className={`${g.arrow} ${g.next}`} onClick={() => show(index + 1)} aria-label="تصویر بعدی">›</button>
            <span className={g.count} aria-live="polite">{fa(index + 1)} / {fa(images.length)}</span>
          </>
        )}
      </div>
      {many && (
        <ul ref={thumbs} className={g.thumbs} data-gallery="" aria-label={`انتخاب تصویر ${name}`}>
          {images.map((img, i) => (
            <li key={img.src}>
              <button type="button" className={g.thumb} aria-current={i === index ? "true" : undefined} aria-label={`نمایش تصویر ${fa(i + 1)}`} onClick={() => show(i)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} srcSet={img.thumbSrcSet} sizes="80px" alt="" width={80} height={80} loading="lazy" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

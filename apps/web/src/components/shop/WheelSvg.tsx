import type { CSSProperties } from "react";

/** A label's font size: what fits the slice's width at the label's radius (about 0.55 em per character), between 6 and 11. */
export function fontFor(label: string, n: number): number {
  const width = 2 * Math.PI * 66 / n * 0.86;
  return Math.max(6, Math.min(11, width / (Math.max(1, label.length) * 0.55)));
}

/** The wheel itself: n slices in their colours with their labels, a hub; rotated by `rotation` degrees (the pointer is at the top). */
export default function WheelSvg({ slices, rim, rotation = 0, className, style, label }: { slices: { label: string; color: string }[]; rim: string; rotation?: number; className?: string; style?: CSSProperties; label: string }) {
  const n = Math.max(1, slices.length);
  return (
    <svg viewBox="-110 -110 220 220" className={className} style={{ ...style, transform: `rotate(${rotation}deg)` }} role="img" aria-label={label}>
      <circle r="108" fill={rim} />
      {slices.map((seg, i) => {
        const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
        const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
        const mid = ((i + 0.5) * 360) / n;
        const large = 360 / n > 180 ? 1 : 0;
        return (
          <g key={i}>
            <path d={`M0 0 L${100 * Math.cos(a0)} ${100 * Math.sin(a0)} A100 100 0 ${large} 1 ${100 * Math.cos(a1)} ${100 * Math.sin(a1)} Z`} fill={seg.color} stroke="#fff" strokeWidth="1.5" />
            {/* tangential: the slice under the pointer (top) reads upright; long labels get a smaller size to fit the slice's width */}
            <text transform={`rotate(${mid}) translate(0 -66)`} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize={fontFor(seg.label, n)} fontWeight={800} style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,.28)", strokeWidth: 2.2 }}>
              {seg.label}
            </text>
          </g>
        );
      })}
      <circle r="16" fill="#fff" stroke={rim} strokeWidth="4" />
    </svg>
  );
}

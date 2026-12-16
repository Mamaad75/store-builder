import { MAX_OUTPUT_DIMENSION, MAX_UPLOAD_BYTES } from "@store-builder/shared/modules/media/limits";

/** What the picker accepts. The server checks the real bytes again; this is only a convenience. */
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPT_ATTR = ACCEPTED_TYPES.join(",");
/**
 * A source file may be larger than the upload limit: the editor re-encodes it (at most 2048 px a side, like the server's own output),
 * which brings an ordinary phone photo well under 5 MB. Anything this big is refused before it is decoded.
 */
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

export type AspectKey = "original" | "1:1" | "4:3" | "3:4" | "16:9";
export const ASPECT_LABELS: Record<AspectKey, string> = { original: "اصلی", "1:1": "مربع", "4:3": "۴:۳", "3:4": "عمودی ۳:۴", "16:9": "عریض ۱۶:۹" };
export function aspectValue(key: AspectKey, natural: { width: number; height: number }): number {
  if (key === "original") return natural.width / Math.max(1, natural.height);
  const [a, b] = key.split(":").map(Number);
  return a! / b!;
}

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Why a picked file cannot be used, or null. */
export function checkSource(file: { type: string; size: number }): string | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) return "فقط تصویر JPEG، PNG یا WebP مجاز است.";
  if (file.size === 0) return "فایل خالی است.";
  if (file.size > MAX_SOURCE_BYTES) return "حجم فایل بیش از ۲۰ مگابایت است.";
  return null;
}

/** The output size: the crop, scaled down so neither side is above the limit (never scaled up). */
export function outputSize(w: number, h: number, max = MAX_OUTPUT_DIMENSION): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** The size of the box a w×h image needs once turned by `deg` degrees. */
export function rotatedBox(w: number, h: number, deg: number): { width: number; height: number } {
  const r = (deg * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return { width: Math.round(w * c + h * s), height: Math.round(w * s + h * c) };
}

/**
 * True when the edit changed nothing: no turn and the crop is the whole picture (within a pixel of rounding). The original file is then
 * sent as it is (no re-encoding), provided it is within the upload limit.
 */
export function isUntouched(area: Area, natural: { width: number; height: number }, rotation: number, size: number): boolean {
  const whole = Math.abs(area.x) <= 1 && Math.abs(area.y) <= 1 && Math.abs(area.width - natural.width) <= 1 && Math.abs(area.height - natural.height) <= 1;
  return whole && rotation % 360 === 0 && size <= MAX_UPLOAD_BYTES;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("decode"));
    img.src = src;
  });

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Cut `area` (pixels of the turned picture, as react-easy-crop reports it) out of the picture and encode it. PNG stays PNG (a logo keeps
 * its transparency) unless that is too big; everything else becomes a JPEG. The server re-encodes to WebP in any case.
 */
export async function renderCrop(src: string, sourceType: string, area: Area, rotation: number, name: string): Promise<File> {
  const img = await loadImage(src);
  const box = rotatedBox(img.naturalWidth, img.naturalHeight, rotation);
  const turned = document.createElement("canvas");
  turned.width = box.width;
  turned.height = box.height;
  const t = turned.getContext("2d")!;
  t.translate(box.width / 2, box.height / 2);
  t.rotate((rotation * Math.PI) / 180);
  t.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const out = outputSize(area.width, area.height);
  const canvas = document.createElement("canvas");
  canvas.width = out.width;
  canvas.height = out.height;
  const c = canvas.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(turned, area.x, area.y, area.width, area.height, 0, 0, out.width, out.height);

  const base = name.replace(/\.[^.]+$/, "") || "image";
  if (sourceType === "image/png") {
    const png = await toBlob(canvas, "image/png");
    if (png && png.size <= MAX_UPLOAD_BYTES) return new File([png], `${base}.png`, { type: "image/png" });
  }
  // a PNG with transparency that is too big: flatten onto white before JPEG (JPEG has no alpha, the default would be black)
  const flat = document.createElement("canvas");
  flat.width = out.width;
  flat.height = out.height;
  const f = flat.getContext("2d")!;
  f.fillStyle = "#ffffff";
  f.fillRect(0, 0, out.width, out.height);
  f.drawImage(canvas, 0, 0);
  for (const q of [0.92, 0.85, 0.75]) {
    const jpg = await toBlob(flat, "image/jpeg", q);
    if (jpg && jpg.size <= MAX_UPLOAD_BYTES) return new File([jpg], `${base}.jpg`, { type: "image/jpeg" });
  }
  throw new Error("too_large");
}

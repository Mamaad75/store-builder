import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@store-builder/shared/modules/media/limits";
import { MAX_SOURCE_BYTES, aspectValue, checkSource, isUntouched, outputSize, rotatedBox } from "./image-edit";

describe("image editor rules", () => {
  it("accepts JPEG, PNG and WebP up to the source limit only", () => {
    expect(checkSource({ type: "image/png", size: 10 })).toBeNull();
    expect(checkSource({ type: "image/webp", size: MAX_SOURCE_BYTES })).toBeNull();
    expect(checkSource({ type: "image/gif", size: 10 })).toMatch(/JPEG/);
    expect(checkSource({ type: "image/heic", size: 10 })).toMatch(/JPEG/);
    expect(checkSource({ type: "image/jpeg", size: 0 })).toBe("فایل خالی است.");
    expect(checkSource({ type: "image/jpeg", size: MAX_SOURCE_BYTES + 1 })).toMatch(/۲۰/);
  });

  it("scales the output down to 2048 px a side, never up", () => {
    expect(outputSize(4000, 3000)).toEqual({ width: 2048, height: 1536 });
    expect(outputSize(1000, 3000)).toEqual({ width: 683, height: 2048 });
    expect(outputSize(400, 300)).toEqual({ width: 400, height: 300 });
  });

  it("turns the box with the picture; 'original' follows that shape", () => {
    expect(rotatedBox(400, 300, 0)).toEqual({ width: 400, height: 300 });
    expect(rotatedBox(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(aspectValue("original", { width: 300, height: 400 })).toBe(0.75);
    expect(aspectValue("16:9", { width: 1, height: 1 })).toBeCloseTo(16 / 9);
    expect(aspectValue("1:1", { width: 5, height: 1 })).toBe(1);
  });

  it("sends the original file untouched only when nothing changed and it fits the upload limit", () => {
    const n = { width: 400, height: 300 };
    expect(isUntouched({ x: 0, y: 0, width: 400, height: 300 }, n, 0, 1000)).toBe(true);
    expect(isUntouched({ x: 1, y: 0, width: 399, height: 300 }, n, 0, 1000)).toBe(true); // rounding
    expect(isUntouched({ x: 0, y: 0, width: 300, height: 300 }, n, 0, 1000)).toBe(false); // cropped
    expect(isUntouched({ x: 0, y: 0, width: 400, height: 300 }, n, 90, 1000)).toBe(false); // turned
    expect(isUntouched({ x: 0, y: 0, width: 400, height: 300 }, n, 0, MAX_UPLOAD_BYTES + 1)).toBe(false); // must be re-encoded smaller
  });
});

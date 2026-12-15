import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LinePhoto, PurchaseHeader } from "./Purchase";

describe("purchase navigation", () => {
  it.each([0, 1, 2])("marks only the active step at stage %i", (stage) => {
    const html = renderToStaticMarkup(<PurchaseHeader stage={stage} />);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html.match(/data-done="true"/g) ?? []).toHaveLength(stage);
    expect(html.includes('href="/cart"')).toBe(stage > 0);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("uses a decorative fallback when a line has lost its photo", () => {
    expect(renderToStaticMarkup(<LinePhoto />)).not.toContain("<img");
    const html = renderToStaticMarkup(<LinePhoto src="/test.webp" />);
    expect(html).toContain('alt=""');
    expect(html).toContain('loading="lazy"');
  });
});

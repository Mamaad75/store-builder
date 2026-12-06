import { answerTorob, parseTorobRequest, torobItems, type TorobResult } from "../domain/feed.js";
import { verifyTorobToken } from "../domain/token.js";
import type { TorobSources } from "./ports.js";

const EMPTY_PAGE: TorobResult = { api_version: "torob_api_v3", current_page: 1, total: 0, max_pages: 1, next_cursor: null, products: [] };
const EMPTY_CURSOR: TorobResult = { api_version: "torob_api_v3", total: null, max_pages: null, next_cursor: null, products: [] };

/**
 * Torob's product API for one store: the token first (only Torob, with a token made for this store's host), then the request shape, then
 * the store's published products. Returns Torob's own status codes and bodies: 401 / 400 {"error"}, or 200 with the list.
 */
export class TorobFeedService {
  constructor(private readonly s: TorobSources) {}

  async products(label: string, token: string | undefined, body: unknown): Promise<{ status: 200 | 400 | 401; body: TorobResult | { error: string } }> {
    const { audiences, canonicalOrigin } = await this.s.hostsOf(label);
    const problem = verifyTorobToken(token, { audiences, nowSeconds: this.s.nowSeconds(), signatureValid: this.s.signatureValid });
    if (problem) {
      this.s.refused?.(label, problem);
      return { status: 401, body: { error: `invalid torob token (${problem})` } };
    }
    const req = parseTorobRequest(body);
    if ("error" in req) return { status: 400, body: { error: req.error } };
    const live = await this.s.publishedData(label);
    if (!live) return { status: 200, body: req.kind === "cursor" ? EMPTY_CURSOR : EMPTY_PAGE };
    const items = torobItems(live.data, {
      origin: canonicalOrigin,
      mediaUrl: (k) => this.s.mediaUrl(k),
      times: await this.s.productTimes(live.storeId, live.data.products.map((p) => p.id)),
    });
    return { status: 200, body: answerTorob(items, req) };
  }
}

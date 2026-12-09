import { NextResponse, type NextRequest } from "next/server";
import { readSessionCookie } from "@/lib/session-cookie";
import { getAppEnv } from "@/lib/env";
import { securityHeaders } from "@/lib/security-headers";
import { getHostPolicy } from "@/lib/host-policy";
import { normalizeHostHeader } from "@store-builder/shared/lib/hostname";
import { STORE_ROUTE_PREFIX, decideRoute, decideStoreRoute } from "@store-builder/shared/lib/store-routing";
import { customLookupName } from "@store-builder/shared/modules/domains/custom-domain";
import { isStarterAssetPath } from "@store-builder/shared/lib/storage/starter-assets";
import { canonicalHostOf, labelForCustomHost, resolveProductRedirect } from "@/gateway/public";
import { apiBaseUrl } from "@/lib/api-client";
import { SHOP_API_PREFIX, shopApiPath } from "@/lib/shop/shop-route";
import { TOROBPAY_MAX_FORM_BYTES, TOROBPAY_RETURN_PATH, torobPayReturnQuery } from "@/lib/shop/torobpay-return";

/**
 * Early redirect for dashboard and draft-preview requests without a session cookie. This is a convenience layer only (it does not
 * validate the token): authorisation is enforced again on the server in layouts/actions via requireUser(), which asks the API.
 */
function requireSession(req: NextRequest): NextResponse {
  if (!readSessionCookie((n) => req.cookies.get(n)?.value)) {
    const url = new URL("/login", req.nextUrl.origin);
    const theme = req.nextUrl.searchParams.get("theme");
    const callback = req.nextUrl.pathname === "/dashboard/stores/new" && theme && /^[a-z][a-z0-9-]{0,39}$/.test(theme)
      ? `/dashboard/stores/new?theme=${theme}`
      : req.nextUrl.pathname;
    url.searchParams.set("callbackUrl", callback);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

const NO_STORE = { "Cache-Control": "no-store" } as const;
/** Where Torob reads a store's products (the path Torob's documentation uses). */
const TOROB_PRODUCTS_PATH = "/torob_api/v3/products";
/**
 * Torob Pay returns the buyer with a cross-site form POST. Pages are not POST targets, so it is answered with a 303 to the GET page of
 * the same address carrying only transactionId and state (torobPayReturnQuery). The GET is a top-level navigation, so the browser's
 * SameSite=Lax return-key cookie goes with it.
 */
async function torobPayReturn(req: NextRequest, host: string): Promise<Response> {
  const env = getAppEnv();
  const to = new URL(`${env.APP_PROTOCOL}://${host}${TOROBPAY_RETURN_PATH}`);
  const small = Number(req.headers.get("content-length") ?? "0") <= TOROBPAY_MAX_FORM_BYTES;
  const body = small ? await req.text().catch(() => "") : "";
  to.search = torobPayReturnQuery(req.headers.get("content-type"), body).toString();
  return NextResponse.redirect(to.toString(), { status: 303, headers: NO_STORE });
}



/** One neutral 404 for everything unavailable: the application's own not-found page, never cacheable. */
const neutralNotFound = (req: NextRequest) => NextResponse.rewrite(new URL("/--not-found", req.url), { status: 404, headers: NO_STORE });

async function route(req: NextRequest): Promise<Response> {
  const env = getAppEnv();
  const policy = getHostPolicy();
  // Only the raw Host header is trusted; X-Forwarded-Host / Forwarded / X-Original-Host are never read. Any host that is not
  // the configured root domain, www.<root> or a valid store subdomain is answered here with the neutral 404 (unknown hosts).
  let decision = decideRoute(req.headers.get("host"), req.nextUrl.pathname, policy.rootDomain, policy.aliases);
  const host = normalizeHostHeader(req.headers.get("host"));

  // D-DOMAINS: a host that is neither the platform nor one of its subdomains may be a store's VERIFIED custom domain. Only a well-formed
  // name outside the platform's own domain is looked up; the answer is cached, and an unknown or unanswerable one is the neutral 404.
  let viaCustomDomain = false;
  const customName = decision.kind === "not_found" && host ? customLookupName(host, policy.rootDomain) : null;
  if (customName) {
    const label = await labelForCustomHost(customName).catch(() => null);
    if (label) {
      // A domain on our nameservers also answers on www (we serve its zone): every page there moves to the domain itself, once.
      if (customName.startsWith("www.") && (req.method === "GET" || req.method === "HEAD")) {
        const canonical = await canonicalHostOf(label).catch(() => null);
        if (canonical && host && canonical !== host) {
          return NextResponse.redirect(`${env.APP_PROTOCOL}://${canonical}${req.nextUrl.pathname}${req.nextUrl.search}`, { status: 301, headers: NO_STORE });
        }
      }
      decision = decideStoreRoute(label, req.nextUrl.pathname);
      viaCustomDomain = true;
    }
  }

  if (decision.kind === "not_found") return neutralNotFound(req);

  // A store whose custom domain is active is reached there: pages asked on its subdomain are permanently redirected (same path and
  // query: order links, payment returns and old bookmarks keep working). The shop API and starter assets are served on either host.
  if (decision.kind === "store" && !viaCustomDomain && (req.method === "GET" || req.method === "HEAD") && !req.nextUrl.pathname.startsWith(SHOP_API_PREFIX) && !isStarterAssetPath(req.nextUrl.pathname)) {
    const canonical = await canonicalHostOf(decision.label).catch(() => null);
    if (canonical && host && canonical !== host) {
      return NextResponse.redirect(`${env.APP_PROTOCOL}://${canonical}${req.nextUrl.pathname}${req.nextUrl.search}`, { status: 301, headers: NO_STORE });
    }
  }

  if (decision.kind === "store" && isStarterAssetPath(req.nextUrl.pathname)) return NextResponse.next();

  if (decision.kind === "store" && req.method === "POST" && host && req.nextUrl.pathname.replace(/\/$/, "") === TOROBPAY_RETURN_PATH) return torobPayReturn(req, host);

  // Phases 3.3/3.4: the storefront's cart and checkout call /api/shop/* on the store's OWN host; it is forwarded to that store's shopper
  // routes of the API (the label comes from the host). Headers pass through unchanged (cookies, Origin, the X-Forwarded-For Caddy set).
  if (decision.kind === "store" && req.nextUrl.pathname.startsWith(SHOP_API_PREFIX)) {
    const apiPath = shopApiPath(decision.label, req.nextUrl.pathname);
    if (!apiPath) return neutralNotFound(req);
    return NextResponse.rewrite(new URL(`${apiPath}${req.nextUrl.search}`, apiBaseUrl()), { headers: NO_STORE });
  }

  // Torob's product API on the store's own host (Torob-Sync product_api_v3): forwarded to the API, which checks Torob's token (made for
  // this very host) and answers from the published storefront. POST only; anything else is the neutral 404.
  if (decision.kind === "store" && req.nextUrl.pathname.replace(/\/$/, "") === TOROB_PRODUCTS_PATH) {
    if (req.method !== "POST") return neutralNotFound(req);
    return NextResponse.rewrite(new URL(`/api/public/stores/${encodeURIComponent(decision.label)}/torob/products`, apiBaseUrl()), { headers: NO_STORE });
  }

  if (decision.kind === "store") {
    if (decision.productSlug !== null) {
      // A historical product slug: a real, permanent 301 straight to the slug the LIVE version uses. `no-store` keeps browsers
      // from caching it, because a rollback or republish can legitimately change where (or whether) it redirects.
      const to = await resolveProductRedirect(decision.label, decision.productSlug);
      if (to && host) {
        return NextResponse.redirect(`${env.APP_PROTOCOL}://${host}/products/${encodeURIComponent(to)}${req.nextUrl.search}`, { status: 301, headers: NO_STORE });
      }
    }
    const target = `${STORE_ROUTE_PREFIX}/${decision.label}${decision.path === "/" ? "" : decision.path}${req.nextUrl.search}`;
    return NextResponse.rewrite(new URL(target, req.url), { headers: NO_STORE });
  }

  const p = req.nextUrl.pathname;
  if (p.startsWith("/dashboard") || p.startsWith("/preview")) return requireSession(req);
  if (p.startsWith("/platform")) return requireSession(req); // phase 3.1: the super admin pages (the role is checked on the server)
  return NextResponse.next();
}

/** Every response, whichever branch produced it (rewrite, redirect, 404, next), carries the platform's security headers. */
export async function proxy(req: NextRequest) {
  const res = await route(req);
  for (const [k, v] of Object.entries(securityHeaders(process.env))) res.headers.set(k, v);
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };

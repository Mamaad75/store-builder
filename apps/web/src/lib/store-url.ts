import { getAppEnv } from "./env";
import { canonicalHostOf } from "@/gateway/public";

/** Public address of a store on the platform: `<protocol>://<label>.<APP_ROOT_DOMAIN>` (never derived from request headers). */
export function publicStoreUrl(label: string, env = getAppEnv()): string {
  return `${env.APP_PROTOCOL}://${label}.${env.APP_ROOT_DOMAIN}`;
}

/**
 * Where the store lives for shoppers and search engines (D-DOMAINS): its verified custom domain, else its subdomain. Used for canonical
 * links, the sitemap, social previews and the dashboard's "view store" link. Falls back to the subdomain if the API cannot answer.
 */
export async function canonicalStoreUrl(label: string, env = getAppEnv()): Promise<string> {
  const host = await canonicalHostOf(label).catch(() => null);
  return host ? `${env.APP_PROTOCOL}://${host}` : publicStoreUrl(label, env);
}

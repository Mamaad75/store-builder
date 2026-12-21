import { starterMediaKey } from "@store-builder/shared/lib/storage/keys";
import { isStarterAssetPath } from "@store-builder/shared/lib/storage/starter-assets";
import type { RenderContext } from "../types";

// The CTA has no media field. Treat its decorative photo as part of the theme.
export function ActionArt({ ctx }: { ctx: RenderContext }) {
  const { key, version } = ctx.data.template;
  if (ctx.page.type !== "HOME" || version < 4) return null;
  const path = "/theme-demos/" + key + "-action.webp";
  if (!isStarterAssetPath(path)) return null;
  const url = ctx.mediaUrl(ctx.data.images["action-art"]?.key ?? starterMediaKey("demo", path));
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" width={490} height={242} loading="lazy" decoding="async" />;
}

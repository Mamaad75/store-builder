import { editorialLanding } from "./landing";
import type { TemplateModule } from "./types";
import { appliancesTemplate } from "./appliances";
import { arcadeTemplate, arcadeTemplateV2 } from "./arcade";
import { bazaarTemplate, bazaarTemplateV2 } from "./bazaar";
import { bazaarTemplateV3 } from "./bazaar/market";
import { circuitTemplateV3 } from "./circuit/studio";
import { sormehTemplateV3 } from "./sormeh/studio";
import { dookhtTemplateV3 } from "./dookht/studio";
import { arcadeTemplateV3 } from "./arcade/studio";
import { sofrehTemplateV3 } from "./sofreh/studio";
import { bazaarTemplateV5 } from "./bazaar/stall";
import { circuitTemplateV5 } from "./circuit/sheet";
import { sormehTemplateV5 } from "./sormeh/kohl";
import { dookhtTemplateV5 } from "./dookht/issue";
import { arcadeTemplateV5 } from "./arcade/ticket";
import { sofrehTemplateV6 } from "./sofreh/cloth";
import { sofrehTemplateV5 } from "./sofreh/shop";
import { golkhanehTemplateV5 } from "./golkhaneh/glass";
import { golkhanehTemplateV3 } from "./golkhaneh/studio";
import { khanehTemplateV3 } from "./khaneh/studio";
import { circuitTemplate, circuitTemplateV2 } from "./circuit";
import { dookhtTemplate, dookhtTemplateV2 } from "./dookht";
import { golkhanehTemplate, golkhanehTemplateV2 } from "./golkhaneh";
import { khanehTemplate, khanehTemplateV2 } from "./khaneh";
import { sofrehTemplate, sofrehTemplateV2 } from "./sofreh";
import { sormehTemplate, sormehTemplateV2 } from "./sormeh";
import { coffeeTemplate } from "./coffee";
import { fashionTemplate } from "./fashion";
import { generalTemplate } from "./general";

/**
 * Every renderable template module, keyed by `key@version`. Adding a template (or a new version of one) is its folder,
 * one import and one entry here, plus the matching entry in `theme-catalog.ts` (a test keeps the two in sync); the
 * engine, the routes and the data layer do not change.
 *
 * Persisted stores point at a `TemplateVersion` row (key + version). A version that is not registered here resolves to
 * `null` and is reported as unsupported; it is never silently rendered with a different template.
 */
const TEMPLATES: readonly TemplateModule[] = [
  // the eight business themes (2026-11; kit components + own CSS module), then the four MVP themes
  bazaarTemplate, circuitTemplate, sormehTemplate, dookhtTemplate, arcadeTemplate, sofrehTemplate, golkhanehTemplate, khanehTemplate,
  bazaarTemplateV2, circuitTemplateV2, sormehTemplateV2, dookhtTemplateV2, arcadeTemplateV2, sofrehTemplateV2, golkhanehTemplateV2, khanehTemplateV2,
  bazaarTemplateV3, circuitTemplateV3, sormehTemplateV3, dookhtTemplateV3, arcadeTemplateV3, sofrehTemplateV3, golkhanehTemplateV3, khanehTemplateV3,
  ...[bazaarTemplateV3, circuitTemplateV3, sormehTemplateV3, dookhtTemplateV3, arcadeTemplateV3, sofrehTemplateV3, golkhanehTemplateV3, khanehTemplateV3].map(editorialLanding),
  // v5 (2026-12): themes with a skeleton of their own, without the shared v4 landing layer
  bazaarTemplateV5, circuitTemplateV5, sormehTemplateV5, dookhtTemplateV5, arcadeTemplateV5, sofrehTemplateV5, golkhanehTemplateV5, sofrehTemplateV6,
  generalTemplate, coffeeTemplate, fashionTemplate, appliancesTemplate,
];

const index = new Map(TEMPLATES.map((t) => [`${t.key}@${t.version}`, t]));
const extra = new Map<string, TemplateModule>();

export function resolveTemplate(key: string, version: number): TemplateModule | null {
  const k = `${key}@${version}`;
  return extra.get(k) ?? index.get(k) ?? null;
}

export function listRegisteredTemplates(): { key: string; version: number; name: string }[] {
  return TEMPLATES.map((t) => ({ key: t.key, version: t.version, name: t.name }));
}

/** Test seam: registers (or, with an empty list, clears) extra templates so tests can prove template-specific behaviour. */
export function setExtraTemplatesForTests(templates: readonly TemplateModule[]): void {
  extra.clear();
  for (const t of templates) extra.set(`${t.key}@${t.version}`, t);
}

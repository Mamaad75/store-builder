import { randomBytes } from "node:crypto";
import { loadThemeDemo } from "@store-builder/shared/templates/demo";
import type { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { ZodError } from "zod";
import { db } from "../../lib/db.js";
import { getBusinessCategory, inferCategoryFromThemeKey } from "@store-builder/shared/lib/business-categories";
import { pageDefinitionSchema } from "@store-builder/shared/templates/section-parse";
import { allThemes, resolveThemeDefinition } from "@store-builder/shared/templates/theme-catalog";
import { prepareSampleContent } from "./sample-content.js";
import { applyStarterCopy } from "./starter-content.js";
import { templateSettingsSchema } from "@store-builder/shared/templates/sections";
import { ConflictError, NotFoundError, StoreLimitError, ValidationError, PlatformStoreLimitError } from "@store-builder/shared/modules/stores/errors";
import { StoreRepository, type StoreView } from "./repository.js";
import {
  MAX_STORES_PER_USER,
  createStoreSchema,
  storeIdSchema,
  updateBusinessCategorySchema,
  updateStoreSchema,
} from "@store-builder/shared/modules/stores/schemas";
import { z } from "zod";

/**
 * Every function takes `ownerId` as its first argument. It must come from the server-side session
 * (requireUser()), never from request data.
 */

function toValidationError(e: ZodError): ValidationError {
  return new ValidationError(e.flatten().fieldErrors as Record<string, string[]>);
}

function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw toValidationError(r.error);
  return r.data;
}

export function parseStoreId(storeId: unknown): string {
  const r = storeIdSchema.safeParse(storeId);
  if (!r.success) throw new NotFoundError();
  return r.data;
}

/**
 * Themes OFFERED for a new store: active in the database AND registered in code AND not legacy, in catalog order. The display
 * name/description come from the theme's own metadata (a visual direction), not from the seed's `Template.name`.
 * `createStore` still accepts a legacy key (DT-2): nothing about those themes is broken, they are only no longer offered.
 */
export async function listActiveTemplates(): Promise<{ key: string; name: string; description: string }[]> {
  const rows = await db.template.findMany({ where: { isActive: true, versions: { some: { isActive: true } } }, select: { key: true, versions: { where: { isActive: true }, select: { version: true } } } });
  const out: { key: string; name: string; description: string }[] = [];
  const seen = new Set<string>();
  for (const t of allThemes()) {
    // Legacy themes (DT-2) keep working for the stores that use them but are no longer offered for a new store.
    if (t.legacy || seen.has(t.key)) continue;
    seen.add(t.key);
    const row = rows.find((r) => r.key === t.key);
    const version = Math.max(...(row?.versions.map((v) => v.version) ?? []));
    const definition = resolveThemeDefinition(t.key, version);
    if (definition) out.push({ key: t.key, name: definition.meta.name, description: definition.meta.description });
  }
  return out;
}

export async function listStores(ownerId: string): Promise<StoreView[]> {
  return new StoreRepository(ownerId).list();
}

export async function getOnboardingFacts(ownerId: string) {
  return new StoreRepository(ownerId).onboardingFacts();
}

export async function getStore(ownerId: string, storeId: unknown): Promise<StoreView> {
  const store = await new StoreRepository(ownerId).find(parseStoreId(storeId));
  if (!store) throw new NotFoundError();
  return store;
}

/**
 * `opts.maxStores` (pilot, ADR 0005 §18 P-3): the platform-wide number of stores; null/absent = no limit. Checked under a transaction-scoped
 * advisory lock that every create takes, so concurrent creates by different users cannot overshoot it.
 */
export async function createStore(ownerId: string, input: unknown, opts: { maxStores?: number | null } = {}): Promise<{ id: string }> {
  const { name, templateKey, businessCategory, withSampleContent } = parseOrThrow(createStoreSchema, input);
  // What the merchant sells (a label + starter text) is chosen independently of the visual theme.
  const category = getBusinessCategory(businessCategory ?? inferCategoryFromThemeKey(templateKey));
  if (!category) throw new ValidationError({ businessCategory: ["دسته‌بندی انتخاب‌شده معتبر نیست"] });

  return db.$transaction(async (tx) => {
    // Serialise concurrent creates for this user so the limit cannot be exceeded by a race.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${ownerId} FOR UPDATE`;
    const repo = new StoreRepository(ownerId, tx);
    if ((await repo.count()) >= MAX_STORES_PER_USER) throw new StoreLimitError(MAX_STORES_PER_USER);
    if (opts.maxStores != null) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('store-create:platform'))`;
      if ((await tx.store.count()) >= opts.maxStores) throw new PlatformStoreLimitError();
    }

    // Template and version are chosen on the server; clients never supply a version id.
    const version = await tx.templateVersion.findFirst({
      where: { isActive: true, template: { key: templateKey, isActive: true } },
      orderBy: { version: "desc" },
    });
    // A theme must also exist in code (definition + renderer); a store is never created on a theme that cannot be shown.
    if (!version || !resolveThemeDefinition(templateKey, version.version)) throw new ValidationError({ templateKey: ["قالب انتخاب‌شده معتبر نیست"] });

    const settings = templateSettingsSchema.parse(version.defaultSettings);
    const demo = withSampleContent ? loadThemeDemo(templateKey, version.version) : null;
    const initialId = demo ? randomBytes(16).toString("hex") : undefined;
    const sample = demo && initialId ? prepareSampleContent(demo, initialId, ownerId) : null;
    // Blank stores retain the existing category-specific starter copy.
    const pages = sample?.pages ?? applyStarterCopy(z.array(pageDefinitionSchema).parse(version.defaultPages), category.starter);

    const store = await tx.store.create({
      data: {
        ownerId,
        templateVersionId: version.id,
        name,
        businessCategory: category.key,
        settings: sample?.description === undefined ? settings : { ...settings, description: sample.description },
        ...(sample && {
          id: initialId,
          media: { createMany: { data: sample.media } },
          categories: { createMany: { data: sample.categories } },
        }),
        pages: {
          create: pages.map((p, i) => ({
            type: p.type,
            title: p.title,
            slug: p.slug,
            sections: p.sections as unknown as Prisma.InputJsonValue,
            position: i,
          })),
        },
      },
      select: { id: true },
    });
    if (sample) await repo.createStarterProducts(store.id, sample.products);
    return store;
  });
}

/** A save changes only the pages it names; an empty text removes that page (stored settings never hold blank pages). */
function mergeInfoPages(current: Partial<Record<string, string>>, patch: Partial<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = Object.fromEntries(Object.entries(current).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].trim() !== ""));
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v.trim() === "") delete out[k];
    else out[k] = v;
  }
  return out;
}

const stripUndefined = <T extends object>(o: T | undefined) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined));

export async function updateStore(ownerId: string, storeId: unknown, input: unknown): Promise<StoreView> {
  const id = parseStoreId(storeId);
  const patch = parseOrThrow(updateStoreSchema, input);
  const repo = new StoreRepository(ownerId);

  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await repo.find(id);
    if (!current) throw new NotFoundError();
    const settings = templateSettingsSchema.parse(current.settings);
    const next = {
      ...settings,
      ...(patch.primaryColor !== undefined && { primaryColor: patch.primaryColor }),
      contact: { ...settings.contact, ...patch.contact },
      social: { ...settings.social, ...patch.social },
      typography: { ...settings.typography, ...stripUndefined(patch.typography) },
      ...(patch.description !== undefined && { description: patch.description }),
      ...(patch.enamad !== undefined && { enamad: patch.enamad }),
      ...(patch.enamadVerify !== undefined && { enamadVerify: patch.enamadVerify }),
      ...(patch.infoPages !== undefined && { infoPages: mergeInfoPages(settings.infoPages, patch.infoPages) }),
      ...(patch.announcement !== undefined && { announcement: patch.announcement }),
    };
    // A save that changes nothing writes nothing and does not bump the draft revision.
    if ((patch.name === undefined || patch.name === current.name) && isDeepStrictEqual(next, settings)) return current;
    const ok = await repo.updateDraft(id, current.draftRevision, {
      ...(patch.name !== undefined && { name: patch.name }),
      settings: next,
    });
    if (ok) {
      const updated = await repo.find(id);
      if (updated) return updated;
      throw new NotFoundError();
    }
  }
  throw new ConflictError();
}

/**
 * Changes the business category label. This is metadata: it does not modify pages, sections, products, categories,
 * settings, colors or typography, and it does not bump `draftRevision` (nothing the renderer shows changes). Ownership
 * is part of the atomic UPDATE; a concurrent change by another tab is an explicit ConflictError.
 */
export async function updateBusinessCategory(ownerId: string, storeId: unknown, input: unknown): Promise<{ businessCategory: string; changed: boolean }> {
  const id = parseStoreId(storeId);
  const { businessCategory, expected } = parseOrThrow(updateBusinessCategorySchema, input);
  if (!getBusinessCategory(businessCategory)) throw new ValidationError({ businessCategory: ["دسته‌بندی انتخاب‌شده معتبر نیست"] });
  const result = await new StoreRepository(ownerId).setBusinessCategory(id, expected, businessCategory);
  if (result === "notfound") throw new NotFoundError();
  if (result === "conflict") throw new ConflictError();
  return { businessCategory, changed: result === "changed" };
}

export async function deleteStore(ownerId: string, storeId: unknown, confirmName: unknown): Promise<void> {
  const id = parseStoreId(storeId);
  const repo = new StoreRepository(ownerId);
  const store = await repo.find(id);
  if (!store) throw new NotFoundError();

  const typed = typeof confirmName === "string" ? confirmName.trim() : "";
  if (typed !== store.name) {
    throw new ValidationError({ confirmName: ["نام واردشده با نام فروشگاه مطابقت ندارد"] });
  }
  if (!(await repo.deleteConfirmed(id, store.name))) throw new NotFoundError();
}

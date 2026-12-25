# Business categories, themes and the section registry (phase 9A)

> **Paths (migration of 2026-11-19, `docs/migration-plan.md`):** `src/modules/*`, `src/lib/storage`, `src/lib/db.ts`, `src/test/*`, `prisma/` and `scripts/` mentioned below now live in `apps/api/…`; pure template, SEO, text and helper code lives in `packages/shared/src/…`; Server Actions, pages and components stay in `apps/web/src/…`. Names and behaviour are unchanged.

Three concepts are kept apart:

| Concept | Where | What it does |
|---|---|---|
| **Business category** (what the merchant sells) | `Store.businessCategory` + `src/lib/business-categories.ts` | A label, suggested themes and starter text used **once, at store creation**. The renderer never reads it. |
| **Theme** (visual direction) | `Template` / `TemplateVersion` rows (unchanged) + `src/templates/<key>/` | Layout, styling and component composition. Identified by `(key, version)`; a published version is immutable, a redesign is a new version. |
| **Content** | Product, Category, Media, `Page.sections`, `Store.settings` | Shared by every theme. |

`general`, `coffee` and `fashion` are **themes** now (display names "ساده و همه‌منظوره", "گرم و ادیتوریال", "مینیمال و مدرن"); their database keys and version 1 seeds are untouched. Any category can be combined with any theme.

## Business category

* Column `Store.businessCategory` (text, default `general`). The CHECK validates the **key format** only (`^[a-z][a-z0-9-]{0,39}$`); the application registry (`general`, `coffee-food`, `fashion`, `home-appliances`) is the allowlist. Adding a category needs no migration.
* Backfill in the migration: `coffee -> coffee-food`, `fashion -> fashion`, anything else `-> general` (best effort; owners can change it). A stored value the registry does not know still renders and can be changed.
* **Starter text is applied only while a store is created** (`applyStarterCopy`: replaces wording of the existing home hero / home image+text / about text; never adds, removes or reorders sections). Changing the category later changes the label only.
* **Metadata, not draft content:** `updateBusinessCategory` is one atomic compare-and-set (`WHERE id AND ownerId AND businessCategory = expected`). It does **not** bump `draftRevision` (no rendered content changes), writes nothing for a same-value save, and answers a stale form with `ConflictError`. Ownership is part of the statement (foreign/missing/malformed store = the same `NotFoundError`).

## Themes

* `ThemeDefinition` (pure, `src/templates/theme.ts`): key, version, display metadata, the extra section definitions the theme brings, and its editor spec. `TemplateModule` (React) adds the Layout and components and **must implement every core section type** (type-checked), so content is portable between themes.
* Two registries, kept in sync by a test: the pure `theme-catalog.ts` (server code, validation, editing, scripts) and the React `registry.ts`. Adding a theme = its folder + one line in each. The engine, routes and data layer do not change.
* Store creation validates the theme server-side: active in the database **and** present in the catalog. A store is never created on a theme that cannot be shown. Existing stores pinned to a theme that no code registers get the explicit "unsupported" outcome.
* Version 1 of coffee and fashion are now real themes, so existing coffee/fashion stores (which previously had no preview or editor) work without migration.

## Section registry

`SectionDefinition` = type, label, strict props schema, defaults, form fields, image flag. Core types live in the core; a theme's extra types are **namespaced by the theme** (`coffee.openingHours`, `fashion.sizeGuide`), never by a category, and a theme cannot define a type outside its own namespace. Validation of persisted JSON (`parseSection`, the storefront contract, seeds) uses the **global** registry, independent of the active theme. Extra types must stay permanent (renaming one would invalidate stored data and snapshots).

## Three section states

| State | Definition | Behaviour |
|---|---|---|
| **active** | valid, known to the registry, **approved** by the active theme's editor spec for that page | rendered, editable, reorderable |
| **dormant** | valid and known to the registry, but **not approved** by the active theme | stored value kept verbatim and in place, never rendered, never in storefront data, does not block editing, still counts toward the 20-section limit; removable **only** by an explicit owner action (`removeDormantSection`) |
| **invalid** | not an array/object, type unknown to every theme, props failing the strict schema, duplicate id, extra copy of an active singleton | Phase 8 recovery protections unchanged: edits are refused until the explicit recovery MOVES the entries verbatim to `legacySections` |

Preservation criterion (not byte equality: JSONB does not keep object key order): all keys and values, array order, section order and every reference (`imageId`) are unchanged, and nothing is normalised or rewritten. Implementation: analysis keeps each entry's stored value (`raw`); every edit writes back `raw` for entries it does not deliberately change, and reordering swaps only active entries (dormant entries never move).

**Media:** dormant sections stay in `Page.sections`, so `isMediaReferenced` (page-JSON scan) keeps their images protected; the Phase 7 reference-aware deletion is unchanged. Dormant images never reach `StorefrontData.images` (it is built from rendered sections only). Deleting a dormant section releases its media through the normal reference-aware rule.

## Business themes on the storefront kit (2026-11)

Eight themes, one per business category, owner-approved from a visual preview (original designs informed by each trade's UX patterns; no brand, logo, colour scheme or copy of the reference sites is reused):

| Theme (key) | Name | Category it is suggested for | Display face | Signature |
|---|---|---|---|---|
| `bazaar` | بازار | general | Vazirmatn | brand-coloured hero banner, round category bubbles, category strip under the header |
| `circuit` | مدار | digital (new) | Estedad | graphite hero, key specs as chips, stock as a status dot, products on white |
| `sormeh` | سُرمه | beauty (new) | El Messiri | arch hero frame, powder tones, pill controls, need-based category pills |
| `dookht` | دوخت | fashion | Alexandria | full-width hero with the title on a solid black panel, 3:4 photos, sharp corners, size guide |
| `arcade` | آرکید | digital-goods (new) | Changa | dark by design, glowing hero, 16:9 cards, spec table on cards, activation steps |
| `sofreh` | سفره | coffee-food | Markazi Text | round "plate" photos, menu board with dotted leaders, opening hours band, WhatsApp order |
| `golkhaneh` | گلخانه | flowers (new) | Noto Naskh Arabic | greenhouse-arch frames, occasion pills, same-day delivery band |
| `khaneh` | خانه | home-appliances | IBM Plex Sans Arabic | products whole on white, room tiles, charcoal service band |

* **Structure:** `apps/web/src/templates/kit/kit.tsx` implements every core section and the kit sections once (same markup, wording and
  accessibility as the MVP themes); each theme is `createKitTemplate(definition, its CSS module, options)`. Styling is two CSS modules:
  `kit/base.module.css` (structure, focus, responsive rules, all driven by tokens) and the theme's module (tokens on `.root` and
  `.root .x` overrides, which always win). The pure side is `packages/shared/src/templates/kit/`: section factories
  (`<key>.categories`, `<key>.highlights`, lines, notice, size guide), `kitEditor` and the eight definitions.
* **Kit sections:** `<key>.categories` (the store's own categories as tiles, each showing the image of its first product with one;
  nothing while the store has no categories), `<key>.highlights` ("title: text" lines), plus `sofreh.menu`, `sofreh.hours`,
  `arcade.steps` (an ordered list: a real sequence), `golkhaneh.delivery`, `dookht.sizeGuide`. All singletons, all plain text.
* **No cart yet:** cards link to the product page; `sofreh` cards and every kit product page offer "order on WhatsApp" / "call to order"
  only when the store has a valid number (`buildContactLinks` builds the URL; the product name is URL-encoded).
* **Fonts:** self-hosted from npm (`@fontsource*`, all OFL), imported in `app/layout.tsx`; a file is downloaded only when a page uses
  the face (`font-display: swap`). Every face was checked with a WOFF2 cmap reader for پ چ ژ گ ک ی and Persian digits, and rendered in
  Chrome with ZWNJ words (correct non-joining, no fallback). Readex Pro was dropped: it has no Persian letters. Body text stays Vazirmatn.
* **Contrast:** buttons use `--primary`/`--on-primary` (readable text chosen by the engine) and links `--accent`; the dark theme
  derives a light link colour from the brand. Checked locally with the E2E axe rule set (WCAG 2.2 AA, 1280 and 375 px, no scroll at
  320 px) on all eight themes and five page types, with a light (#facc15) and a dark (#111827) brand colour: no violations. The E2E
  accessibility spec now covers all twelve themes.
* **Specs on cards:** every theme shows up to two spec rows on cards (rule of 9C); themes only style them (chips, a table, quiet rows).
* **Data the themes are ready for but the product does not have yet (phase 3):** compare-at price and discount badges, variants (size,
  colour, shade, weight, platform/duration), several images per product, brand, ratings, digital delivery (codes, download links).
* The four MVP themes are **legacy** (DT-2, `legacy: true`): no longer offered for a new store nor suggested by a category, otherwise
  unchanged (existing stores keep them, they remain switch targets, the API still accepts their keys).

### Kit v2 (2026-11-21, DT-3)

The owner found the first kit "too basic" next to the reference shops, so the shared kit was rebuilt in place (still version 1 of each
theme: nothing is published outside local development yet, see DT-3). Everything is derived from the storefront data contract; nothing
that does not exist (discounts, ratings, cart) is invented, and nothing needs client JavaScript.

* **Header:** a top bar (store description, phone, social icons; it scrolls away, the rest of the header stays sticky), the brand, a
  **search box** (a GET form to `/products?q=`; the carried preview query travels as hidden fields because browsers drop a GET form's
  action query), call/WhatsApp buttons, and a nav row with a **categories menu** (`<details>`, with product counts) when the theme has
  `headerCategories`. Phones get a **bottom dock** (the store's pages with icons); on a product page it is replaced by a sticky
  **order bar** (price + the order route).
* **Home:** the hero gets a decorative layer and, for marketplace themes (`heroAside`), two category tiles beside it; new kit sections
  **`<key>.promos`** (2–4 colour tiles, one per line `title | text | category name`: a tile links only to that store category or to
  all products, so an owner never types a URL) and **`<key>.categoryRows`** (one product rail per category that has products, with
  "see all"). Featured products and category rows are **rails** (scroll snap, a focusable labelled region) or a grid (`featured: "grid"`
  for `sofreh` and `golkhaneh`). Category tiles show product counts; highlights get an icon chosen by keyword (delivery, warranty,
  support, returns…).
* **Product list:** sort links (store order, cheapest, most expensive, in stock first), result count, a search note with "clear", an
  empty state for a search without results, chips with counts that keep the search and the sort, and a **numbered pager**.
* **Product page:** breadcrumbs ending at the product, a three-column layout (photo, details with up to four key specs, a sticky
  **buy box** with price, stock, the order buttons and the store's own first three highlights), the full spec table, and a
  **related products** rail (same category first).
* **Footer:** a service strip (the home page's highlights, on pages that do not already show them), the store with its contact rows,
  quick links, categories and round social buttons.
* **Engine (pure, `packages/shared/src/templates/engine`):** `parseQuery` accepts `q` (display-normalised, cut to 60 characters, dropped
  when nothing searchable is left) and `sort` (`cheap` | `expensive` | `available`; anything else is ignored). `listProducts` searches
  the product name, category name and spec values with the same normalisation as the catalogue search (`makeSearchKey`: Persian
  letters, ASCII digits, ZWNJ as a space; every word must match, at most six words) and sorts stably. Helpers `relatedProducts`,
  `productsInCategory` and `formTarget`.
* **SEO:** search results are `noindex, follow` and canonicalise to the listing they search; a sort never changes the canonical URL.
* **Icons:** an original line icon set in `kit/icons.tsx` (aria-hidden, always next to text or inside a named control).
* **Checked locally** (real Chrome, axe with the E2E rule set): eight themes × five page types × 1280/375 px, with each theme's own
  colour and with a light brand colour (#ffd84d): no violations, no horizontal scroll at 320 px. Links are now a touch darker than the
  accent (`--link` = accent mixed 14% with black) because the themes use off-white pages; the accent alone was 4.49:1 on cream.
* **Existing local databases** keep the seed pages they were created with (a seed never overwrites a template version), so their home
  pages lack the two new sections until they are added in the editor; a fresh database (`pnpm db:reset`) seeds them.

## Business theme refresh

### Bazaar v5: the market stall (2026-12-22)

Owner request: every theme needs a layout of its own, not the same page in other colours. In version 4 the themes differ in the header and
hero, but share everything below (`landing.tsx`, `Showroom.tsx`, `HomeDirectory.tsx`). Version 5 leaves that shared layer. Bazaar is the
first of the eight; the other themes follow one by one.

* **Same sections and data as v4.** `bazaarStallTheme` reuses v4's section definitions exactly: no schema change, no migration, and a v4
  store that switches keeps its content. v1-v4 stay registered and render as before (their tests are pinned to version 4).
* **Code:** `apps/web/src/templates/bazaar/stall.tsx` + `stall.module.css`. From the kit it takes only logic and small parts (price, safe
  image, filter, sort, pager, icons, gallery). Header, home sections, grid, product page and footer are its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Header | one row and a chip menu | large centred search with a department choice, then a department row that ends in a striped awning |
| Top of home | large hero with side cards | round departments, then a slim band (168 px on desktop, never a big hero) |
| Products on home | the same card in every section | a sliding card shelf, a three-row column list, and a board with one panel per department |
| Listing | separate rounded cards | hairline grid without gaps: 4 columns, 3 on tablets, 2 on phones; the title and count come before the filters |
| Product page | shared bottom part with comparison | gallery, details and a sticky buy panel in three columns; related shelf |
| Footer | shared | dense four-column footer |

* **Demo / sample content** (`BAZAAR_STALL`): 8 products in 5 departments, three of them with a price before discount. `sample-content.ts`
  now copies `compareAtPrice` into new stores. `bazaar-product-7/8.webp` are APPENDED to `STARTER_ASSETS`.
* **Any brand colour:** the awning, band and buttons use the store's primary colour with its computed text colour (checked with yellow).
* **Tests:** `own-skeletons.test.tsx` checks the promised structure and an empty store. `skeletons.test.tsx` renders all eight current themes with
  the SAME shop and compares the bare element tree of the header, main part and footer, so colour, font or wording cannot pass as a layout.
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px; no horizontal overflow at 320, 360, 768 and 1024 px.
* **Screenshots:** [desktop home](storefront-refresh/bazaar/home-1440.webp), [mobile home](storefront-refresh/bazaar/home-390.webp),
  [desktop listing](storefront-refresh/bazaar/products-1440.webp), [mobile listing](storefront-refresh/bazaar/products-390.webp),
  [desktop product](storefront-refresh/bazaar/detail-1440.webp), [mobile product](storefront-refresh/bazaar/detail-390.webp).
* **Speed:** a snapping row with inline padding needs the same `scroll-padding-inline`. Without it the row moves before the first paint and
  Chrome records no LCP for the page.
* **Rollout:** deploy web and API together, then run `pnpm db:seed` so new stores are offered version 5.

### Golkhaneh v5: the glasshouse (2026-12-23)

The seventh theme with a skeleton of its own: the front of a glasshouse, shopped by occasion. The one bold element is the **window**: an
arch with a fanlight and glazing bars, and flowers that slide behind the glass.

* **Same sections and data as v4.** `golkhanehGlassTheme` (in `KIT_THEMES_V5`) reuses v4's section definitions; no schema change and no
  migration. v1-v4 stay registered.
* **Code:** `apps/web/src/templates/golkhaneh/glass.tsx` + `glass.module.css`, words for the card in `card-texts.ts`. No client JavaScript of
  its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Top | a badge that read only "until 18" | a bar above the header on every page with the whole promise ("same-day delivery · until 18"), from the shop's own delivery section |
| Hero | text beside an arched photo strip | words, the window, and a list of names: one flower in stock per occasion, by swipe, keyboard or link (scroll snapping) |
| Categories | small links with one icon | "for which occasion?": a wall of large photos, edge to edge |
| Products | arched pairs in boxes | two columns of large arches; on the home page the second column stands lower, like two sides of a path |
| Delivery | text box | a clock whose hand points at the hour the shop wrote |
| Gift card | a hint in a closed panel | written cards at home; on the product page the chosen occasion changes the words |
| Product page | details in a card | large arch, facts in a row, message card, care notes, a row of related flowers |
| Footer | boxes | a soft green rise with the shop's name, occasions, pages and contact ways |

* **Message card:** radio buttons and CSS. The occasion of the flower's own category is chosen at first (`occasionOf`, by keywords in the
  category name). The WhatsApp order link carries the words; on a live shop with a cart the text says to put them in the order's existing
  note field. Nothing new is stored.
* **No mark on the visible flower in the list:** Chrome (2026-12) computes `view-timeline` on the inline axis backwards in a right-to-left
  scroller, so a CSS-only mark pointed at the wrong name and was left out.
* **Demo / sample content** (`GOLKHANEH_GLASS`): 8 products in 4 occasions. `golkhaneh-product-7/8.webp` (red roses, yellow tulips) are
  recoloured from the project's own photos and APPENDED to `STARTER_ASSETS`. The public demo adds a sample phone and WhatsApp number (zeros).
* **Tests:** `own-skeletons.test.tsx` (structure, bar, clock, window, arches, card, empty store) and `card-texts.test.ts`.
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440, 768 and 390 px and on three at 1024 px; no horizontal overflow and no
  word broken in the middle at 14 widths from 320 to 1920 px.
* **Screenshots:** [desktop home](storefront-refresh/golkhaneh/home-1440.webp), [mobile home](storefront-refresh/golkhaneh/home-390.webp),
  [desktop listing](storefront-refresh/golkhaneh/products-1440.webp), [mobile listing](storefront-refresh/golkhaneh/products-390.webp),
  [desktop product](storefront-refresh/golkhaneh/detail-1440.webp), [mobile product](storefront-refresh/golkhaneh/detail-390.webp).

### Sofreh v6: the cloth (2026-12-23)

The sixth theme with a skeleton of its own. Version 5 (below) had turned Sofreh from a café into an online coffee shop; the owner confirmed
that it stays "about selling coffee beans or coffee equipment". Version 6 keeps that shop and lays it out as a printed list on a *sofreh*: a
white cloth with a woven stripe in the shop's colour and a fringe, round photos like dishes, dotted leaders from every name to its price.

* **Same sections and data as v4 and v5.** `sofrehClothTheme` (`KIT_THEMES_V6`) reuses the section definitions; no schema change and no
  migration. v5 is published, so it was not touched; v1-v5 stay registered.
* **Code:** `apps/web/src/templates/sofreh/cloth.tsx` + `cloth.module.css`, no client JavaScript of its own.
* **Skeleton:**

| Part | v5 | v6 |
| --- | --- | --- |
| Header | sticky, wide search, category menu | one simple line: name, pages, phone number and a WhatsApp order key (own row on phones) |
| Hero | tall dark panel with counts | short dark-roast band; a round photo hangs over its edge |
| Categories | tiles | large words, like the chapters of a list |
| Products | grid of four-column cards | dotted list grouped by category: two columns at home, one long column with the category beside it in the listing |
| Set | product strip | "starter set": one product in stock of every category, with plus signs and their real sum |
| Brew guide | shared panel | recipes side by side; repeated on the product page of a coffee |
| Hours | contact page only | dark board with leaders and the two order keys |
| Product page | panels and tables | compact: one cloth with a round photo, roast scale (five beans, light to dark), price on a leader |
| Footer | dark columns | the address first with a map link, contact ways, categories with leaders |

* **Roast** is read from a spec whose label contains رست or برشت; other products show no scale and no recipes.
* **Prices:** the unit is written once above the list and stays in the text for screen readers.
* **Map link** is built in the theme from a fixed address (`google.com/maps/search`) and the encoded shop address; it opens only on a click.
* **Demo / sample content** (`SOFREH_CLOTH`): 8 products in 3 categories (beans, brewing, cups). `sofreh-menu-product-1..8.webp` are photos
  made from the project's own pictures (the bag was recoloured) and are APPENDED to `STARTER_ASSETS`. The public demo adds a sample phone
  and WhatsApp number (all zeros).
* **Tests:** `own-skeletons.test.tsx` (structure, line order, grouping, set, roast and recipes, order keys, map link, empty store).
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px and on three at 768 and 1024 px; no horizontal overflow and
  no word broken in the middle at 14 widths from 320 to 1920 px.
* **Screenshots:** [desktop home](storefront-refresh/sofreh/home-1440.webp), [mobile home](storefront-refresh/sofreh/home-390.webp),
  [desktop listing](storefront-refresh/sofreh/products-1440.webp), [mobile listing](storefront-refresh/sofreh/products-390.webp),
  [desktop product](storefront-refresh/sofreh/detail-1440.webp), [mobile product](storefront-refresh/sofreh/detail-390.webp).

### Arcade v5: the ticket (2026-12-23)

The fifth theme with a skeleton of its own. A console menu instead of a shop front: platforms stand in a column beside the page, and the one
bold element is the ticket, a wide card with the facts of the code and a stub behind a perforation. Colour comes from the product photos; coin
yellow only marks what is chosen.

* **Same sections and data as v4.** `arcadeTicketTheme` reuses v4's section definitions; no schema change and no migration. v1-v4 stay
  registered, their tests are pinned to version 4.
* **Code:** `apps/web/src/templates/arcade/ticket.tsx` + `ticket.module.css`, no client JavaScript of its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Header | bar on top, plus a plain list of platforms | the header IS the column beside the page: logo, cart, search, platforms with a game-menu cursor, pages. Up to 1080 px it becomes a bar with a strip of platforms |
| Top of home | boxed hero with product cards | a low band, photo on one side, then one key per platform with the lowest price that can be bought now |
| Products | small two-column cards | tickets: photo, facts (platform, region, amount) and a stub with stock and price; one to a row in the listing, two on the home page |
| Delivery | numbered line | stairs, every step a level higher; also on the product page |
| Campaign | shared | one big ticket in the brand colour, its stub is the link |
| Stock shelf | shared strip | item slots: small squares like a game inventory |
| Product page | shared | photo and facts side by side, a sticky panel as an upright ticket that repeats platform and region under "does it fit your account?" |
| Footer | shared, with category photos | support first: every contact channel as a large key |

* **Layout follows the page, not the screen:** the column takes 280 px, so tickets and the product page use container queries.
* **"Does it fit your account?"** appears only when the product has a spec whose label contains پلتفرم, ریجن, منطقه or دستگاه.
* **Contact page:** shows the channels itself, so the footer leaves them out there.
* **Demo / sample content** (`ARCADE_TICKET`): 8 products on 4 platforms. `arcade-product-7/8.webp` are APPENDED to `STARTER_ASSETS`.
* **Tests:** `own-skeletons.test.tsx` (structure, column, platform prices, ticket, panel and steps, contact channels, empty store).
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px, also with a yellow brand colour; no horizontal overflow and
  no word broken in the middle at 14 widths from 320 to 1920 px.
* **Screenshots:** [desktop home](storefront-refresh/arcade/home-1440.webp), [mobile home](storefront-refresh/arcade/home-390.webp),
  [desktop listing](storefront-refresh/arcade/products-1440.webp), [mobile listing](storefront-refresh/arcade/products-390.webp),
  [desktop product](storefront-refresh/arcade/detail-1440.webp), [mobile product](storefront-refresh/arcade/detail-390.webp).

### Dookht v5: the magazine (2026-12-22)

The fourth theme with a skeleton of its own. A fashion magazine instead of a shelf: photos bleed to the edge, sizes are uneven, corners are
sharp, and the one bold element is very large type. The running stitch (dookht means sewn) appears only as the underline of links.

* **Same sections and data as v4.** `dookhtIssueTheme` reuses v4's section definitions; no schema change and no migration. v1-v4 stay
  registered, their tests are pinned to version 4.
* **Code:** `apps/web/src/templates/dookht/issue.tsx` + `issue.module.css`, no client JavaScript of its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Header | dark bar over the hero | transparent over the cover photo, plain white where no cover follows; on phones the menu is a full-screen dark sheet |
| Top of home | photo with a boxed text and product cards | one photo that fills the page, the title in very large type at its foot |
| Categories | small tiles | tall photos that touch each other from edge to edge, like clothes on a rail (two columns on phones) |
| Products | equal cards | an uneven spread: six places of 3, 4 and 5 columns with different heights that repeat; on phones one wide, two small |
| Campaign | shared | a large headline on strips of paper that runs over the edge of the photo |
| One outfit | shared | a collage of one available piece from each department, with their names and prices as credits |
| Product page | shared | every photo at its own proportions in one column to the edge of the page; name, price, buy button and the open size guide stay in view beside it. On phones the panel follows the first photo |
| Footer | shared, with category photos | one minimal dark row |

* **Contrast on any photo:** the lower shade of the cover belongs to the text block, so it always reaches the top of the title; over a pure
  white photo every word still passes (measured at six sizes, 320 to 1440 px). A shop without a photo gets a plain black cover. The campaign
  headline carries its own paper.
* **Demo / sample content** (`DOOKHT_ISSUE`): 8 products in 4 departments. `dookht-product-7/8.webp` are APPENDED to `STARTER_ASSETS`. The
  cover uses `dookht-cover.webp` (1440x960), because the 620 px hero of v4 is too small for a full page.
* **Size guide:** the existing `dookht.sizeGuide` section of the products page; a store that removes it has none on the product page either.
* **Tests:** `own-skeletons.test.tsx` (structure, header with and without a cover, outfit, gallery and size guide, empty store) and
  `skeletons.test.tsx`.
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px, also with a yellow brand colour; no horizontal overflow
  at 320, 360, 768 and 1024 px.
* **Screenshots:** [desktop home](storefront-refresh/dookht/home-1440.webp), [mobile home](storefront-refresh/dookht/home-390.webp),
  [desktop listing](storefront-refresh/dookht/products-1440.webp), [mobile listing](storefront-refresh/dookht/products-390.webp),
  [desktop product](storefront-refresh/dookht/detail-1440.webp), [mobile product](storefront-refresh/dookht/detail-390.webp).

### Sormeh v5: the stroke of kohl (2026-12-22)

The third theme with a skeleton of its own. A quiet beauty counter: everything hangs on one centre line, products have no boxes, type is
light. The one bold element is a stroke of kohl (sormeh means kohl) drawn over the arch of the hero.

* **Same sections and data as v4.** `sormehKohlTheme` reuses v4's section definitions; no schema change and no migration. v1-v4 stay
  registered, their tests are pinned to version 4.
* **Code:** `apps/web/src/templates/sormeh/kohl.tsx` + `kohl.module.css`, no client JavaScript of its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Header | shared layer | logo in the middle of the first row, search and cart at its sides, a short centred navigation below |
| Top of home | rounded photo on a gradient | half words, half photo in an arch that stands on the edge of the hero |
| Categories | arch tiles | large words on one line, no pictures |
| Products | shared cards | three to a row (two on phones) without box or border, name and price centred; a last odd row stays on the centre line |
| Campaign | shared | the arch upside down, hanging from the top edge |
| One product | shared | "close up": a round photo with its specs on both sides; it prefers a product the row above does not show |
| Product page | shared | one centred column: name, photo, price and buy button, words, specs |
| Footer | shared | light and centred, opening with "hear about new products" |

* **No newsletter form.** The brief asked for one, but the platform has no mailing list, and a form that stores nothing would mislead
  visitors. The footer links to the store's Instagram, Telegram and e-mail instead, and is hidden when the store has none of them.
* **Demo / sample content** (`SORMEH_KOHL`): 8 products in 4 categories. `sormeh-product-7/8.webp` are APPENDED to `STARTER_ASSETS`.
* **Any brand colour:** the tint is mixed from the store's colour; the ink stays.
* **Tests:** `own-skeletons.test.tsx` (structure, header order, close up, product order, footer channels, empty store) and
  `skeletons.test.tsx`.
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px, also with a yellow brand colour; no horizontal overflow
  at 320, 360, 768 and 1024 px.
* **Screenshots:** [desktop home](storefront-refresh/sormeh/home-1440.webp), [mobile home](storefront-refresh/sormeh/home-390.webp),
  [desktop listing](storefront-refresh/sormeh/products-1440.webp), [mobile listing](storefront-refresh/sormeh/products-390.webp),
  [desktop product](storefront-refresh/sormeh/detail-1440.webp), [mobile product](storefront-refresh/sormeh/detail-390.webp).

### Circuit v5: the data sheet (2026-12-22)

The second theme with a skeleton of its own. The idea is a technical data sheet: numbers first, ruled lines, almost no decoration.

* **Same sections and data as v4.** `circuitSheetTheme` reuses v4's section definitions; no schema change and no migration. v1-v4 stay
  registered, their tests are pinned to version 4.
* **Code:** `apps/web/src/templates/circuit/sheet.tsx` + `sheet.module.css`, no client JavaScript of its own.
* **Skeleton:**

| Part | v4 | v5 |
| --- | --- | --- |
| Header | shared layer | one sticky navy bar; on phones the menu and the search open from their own buttons (`<details>`) |
| Top of home | hero with side content | full-width navy hero whose board traces run into the specs of a real product (the first featured one) |
| Products | shared cards | wide rows: photo, name and stock, a ruled spec column, price |
| Comparison | on the product page | on the home page: one table for the department whose products share the most spec labels; rows that differ are bold. Hidden when nothing can be compared |
| All products on home | shared shelf | a price-list table |
| Listing | shared cards | title and count, filters, department tabs, sort links, then the spec rows |
| Product page | shared | sticky gallery, up to four specs as large numbers, buy panel, then "specs / description" tabs (two radio buttons, no script) |
| Footer | shared | a single row; other pages than home also show the home page's service points |

* **Tabs:** a product with up to four specs opens on its description, because those specs already stand above; with more it opens on the specs.
* **Demo / sample content** (`CIRCUIT_SHEET`): 8 products in 4 departments with four specs each. `circuit-product-7/8.webp` are APPENDED to
  `STARTER_ASSETS`.
* **Any brand colour:** the navy comes from the hero photo and stays; traces, tabs, focus and buttons use the store's colour.
* **Tests:** `own-skeletons.test.tsx` (structure, comparison, tabs, footer, empty store) and `skeletons.test.tsx`.
* **Accessibility:** axe (WCAG 2.2 AA) is clean on five pages at 1440 and 390 px, also with a yellow brand colour; no horizontal overflow
  at 320, 360, 768 and 1024 px.
* **Screenshots:** [desktop home](storefront-refresh/circuit/home-1440.webp), [mobile home](storefront-refresh/circuit/home-390.webp),
  [desktop listing](storefront-refresh/circuit/products-1440.webp), [mobile listing](storefront-refresh/circuit/products-390.webp),
  [desktop product](storefront-refresh/circuit/detail-1440.webp), [mobile product](storefront-refresh/circuit/detail-390.webp).

### Entry animations never fade text (2026-12-22)

Scroll-driven entry animations of the older versions started at 20-75% opacity. A reader who stops while a block is half way in sees text
below 4.5:1, and the axe checks in CI failed on it. They now move only; the resting look is unchanged. `a11y.architecture.test.ts` keeps it
that way for every theme stylesheet.

### Sofreh v5: online coffee shop (2026-12-12)

Owner request: Sofreh sold like a café menu (opening hours, menu board, WhatsApp order), but the platform builds online shops. Version 5
redesigns it as an **online coffee shop** (beans, machines, grinders, brewing tools), inspired by a coffee retailer's screenshots the
owner shared. It is an original implementation in our own palette, layout and artwork, not a copy of that site.

* **Same sections as v4.** Section definitions are global per type, so `sofrehShopTheme` reuses v4's objects exactly
  (`KIT_THEMES_V5`, catalog order unchanged). A v4 store switching to v5 loses nothing. v1-v4 stay registered and render as before.
* **Starter pages** (`definitions.ts`, `sofrehShopDefinition`): hero «قهوهٔ تازه‌برشته، تا فنجان شما», category tiles, 8 selected
  products, a brewing banner, a new-products shelf, a brew guide (espresso, moka pot, French press, Turkish), a trust strip, starter picks,
  a story and a call to action. There is no menu or opening hours on the home page; the contact page keeps a support-hours block.
* **Demo / sample content** (`demo.ts`, `SOFREH_SHOP`): 8 products in 4 categories (coffee, brewing tools, grinders, serving). Each coffee
  has specs «نت‌های طعم», «درجهٔ رست» and «وزن». Images `sofreh-shop*.webp` are drawn by `apps/web/scripts/sofreh-shop-art.py`
  (illustrated bags with Persian labels, a moka pot, a grinder, a dripper, a cup, a hero). They are APPENDED to `STARTER_ASSETS`;
  existing files and IDs are unchanged.
* **Visuals** (`apps/web/src/templates/sofreh/shop.tsx` + `shop.module.css`):
  * sticky header with a wide search and the store's categories as chips;
  * dark espresso hero with counts (products, categories, in stock);
  * category tiles with a large first tile;
  * product cards that READ the product's own specs: flavour notes as chips, and the roast level as five dots (روشن…تیره);
  * a product page with breadcrumbs, gallery, purchase panel (price, variant table, buy box), shipping and payment notes, description
    and specs table, and related products;
  * a dark footer with page, category and contact columns.
* **Accessibility:** axe (WCAG 2.1 AA) is clean on the home, listing and product pages at 1366 and 390 px. Caramel text and buttons use
  `--caramel-ink` (#8a4f1f, 4.5:1 or better). There is no horizontal overflow on mobile.
* **Not changed:** the cart, checkout and account pages are shared by all themes (`/cart`, `/checkout`), so they keep the common style.

### Landing merchandising (version 4)

Version 4 layers category discovery, a campaign with an optional editable image, a spotlight, repeatable product shelves and a buying guide over the eight independent storefronts. Each is registered under its theme key and has separate fields and a title in the page editor. The home seed differs per theme and stays within the existing section limit. Sormeh keeps its version 3 product cards. Versions 1–3 retain their registered layouts and section definitions.

The latest demo uses six original product images per theme. Product shelves read catalog prices and stock and cap the number of entries. Optional category selectors use the store's own name or slug. Campaign images and product art use the existing media pipeline. The landing sections add server-rendered HTML and CSS, bounded native scroll and disclosure controls, and no storefront client script.

| Theme | Desktop home | Mobile home |
| --- | --- | --- |
| بازار | [1440 px](theme-previews-v4/bazaar/home-1440.webp) | [390 px](theme-previews-v4/bazaar/home-390.webp) |
| مدار | [1440 px](theme-previews-v4/circuit/home-1440.webp) | [390 px](theme-previews-v4/circuit/home-390.webp) |
| سُرمه | [1440 px](theme-previews-v4/sormeh/home-1440.webp) | [390 px](theme-previews-v4/sormeh/home-390.webp) |
| دوخت | [1440 px](theme-previews-v4/dookht/home-1440.webp) | [390 px](theme-previews-v4/dookht/home-390.webp) |
| آرکید | [1440 px](theme-previews-v4/arcade/home-1440.webp) | [390 px](theme-previews-v4/arcade/home-390.webp) |
| سفره | [1440 px](theme-previews-v4/sofreh/home-1440.webp) | [390 px](theme-previews-v4/sofreh/home-390.webp) |
| گلخانه | [1440 px](theme-previews-v4/golkhaneh/home-1440.webp) | [390 px](theme-previews-v4/golkhaneh/home-390.webp) |
| خانه | [1440 px](theme-previews-v4/khaneh/home-1440.webp) | [390 px](theme-previews-v4/khaneh/home-390.webp) |

Deploy the web and API together, then run `pnpm db:seed` to offer version 4 for new stores. For existing stores, switch to version 4 in Appearance and add the desired new blocks in the page editor. The switch preserves the current section configuration and uses the existing publishing flow.

Merchandising references included [Digikala](https://www.digikala.com/), [Technolife](https://www.technolife.com/), [Lion Computer](https://www.lioncomputer.com/), [Khanoumi](https://www.khanoumi.com/), [Banimode](https://www.banimode.com/), the [Kiana gallery design](https://www.figma.com/design/OeFdBscM2VDhmLDVNks40z/?node-id=0-1), and [Entekhab Center](https://www.entekhabcenter.com/). Intergame and Noa Life could not be opened directly during this pass. The arcade and cafe content use patterns from the working [Pixevel catalog](https://pixevel.com/products?sort=newest) and [Yousefzadeh Coffee catalog](https://yousefzadehcoffee.com/shop/).

### Independent storefronts (version 3)

Each version 3 storefront has its own header, hero, product listing, product detail and footer. The seven themes added after Bazaar own their JSX and CSS in `apps/web/src/templates/<key>/studio.tsx` and `studio.module.css`. Shared primitives render safe media, specifications, filters, pagination, links and other small pieces. The existing section contracts and version 1 and 2 renderers remain registered. Run `pnpm db:seed` to register version 3 in the deployment database.

| قالب | ساختار | دسکتاپ ۱۴۴۰ | موبایل ۳۹۰ |
| --- | --- | --- | --- |
+| بازار | هدر دو ردیفه، بنر کوتاه، دسته‌های گرد، قفسه‌های افقی، شبکهٔ فشرده و فوتر چندستونه | [خانه](theme-previews/bazaar/home-1440.webp) · [فهرست](theme-previews/bazaar/catalog-1440.webp) · [جزئیات](theme-previews/bazaar/product-1440.webp) | [خانه](theme-previews/bazaar/home-390.webp) · [فهرست](theme-previews/bazaar/catalog-390.webp) · [جزئیات](theme-previews/bazaar/product-390.webp) |
| مدار | هدر تیره و چسبان، هیروی آماری، ردیف‌های فنی، گالری چسبان و نمایش بازشوندهٔ مشخصات | [خانه](theme-previews/circuit/home-1440.webp) · [فهرست](theme-previews/circuit/catalog-1440.webp) · [جزئیات](theme-previews/circuit/product-1440.webp) | [خانه](theme-previews/circuit/home-390.webp) · [فهرست](theme-previews/circuit/catalog-390.webp) · [جزئیات](theme-previews/circuit/product-390.webp) |
| سُرمه | لوگوی مرکزی، قاب طاقی، شبکهٔ باز و صفحهٔ محصول تک‌ستونه | [خانه](theme-previews/sormeh/home-1440.webp) · [فهرست](theme-previews/sormeh/catalog-1440.webp) · [جزئیات](theme-previews/sormeh/product-1440.webp) | [خانه](theme-previews/sormeh/home-390.webp) · [فهرست](theme-previews/sormeh/catalog-390.webp) · [جزئیات](theme-previews/sormeh/product-390.webp) |
| دوخت | هدر روی جلد تصویری، شبکهٔ نامتقارن و گالری عمودی با راهنمای اندازهٔ چسبان | [خانه](theme-previews/dookht/home-1440.webp) · [فهرست](theme-previews/dookht/catalog-1440.webp) · [جزئیات](theme-previews/dookht/product-1440.webp) | [خانه](theme-previews/dookht/home-390.webp) · [فهرست](theme-previews/dookht/catalog-390.webp) · [جزئیات](theme-previews/dookht/product-390.webp) |
| آرکید | سایدبار پلتفرم‌ها، ردیف‌های افقی، گام‌های شماره‌دار و پنل سفارش چسبان | [خانه](theme-previews/arcade/home-1440.webp) · [فهرست](theme-previews/arcade/catalog-1440.webp) · [جزئیات](theme-previews/arcade/product-1440.webp) | [خانه](theme-previews/arcade/home-390.webp) · [فهرست](theme-previews/arcade/catalog-390.webp) · [جزئیات](theme-previews/arcade/product-390.webp) |
| سفره | سربرگ کافه، فهرست منو با جداکنندهٔ خط‌چین، ساعات کار و پنل نشانی | [خانه](theme-previews/sofreh/home-1440.webp) · [فهرست](theme-previews/sofreh/catalog-1440.webp) · [جزئیات](theme-previews/sofreh/product-1440.webp) | [خانه](theme-previews/sofreh/home-390.webp) · [فهرست](theme-previews/sofreh/catalog-390.webp) · [جزئیات](theme-previews/sofreh/product-390.webp) |
| گلخانه | نوار زمان ارسال، اسلایدر دستی CSS، کاشی‌های مناسبت و کارت‌های طاقی | [خانه](theme-previews/golkhaneh/home-1440.webp) · [فهرست](theme-previews/golkhaneh/catalog-1440.webp) · [جزئیات](theme-previews/golkhaneh/product-1440.webp) | [خانه](theme-previews/golkhaneh/home-390.webp) · [فهرست](theme-previews/golkhaneh/catalog-390.webp) · [جزئیات](theme-previews/golkhaneh/product-390.webp) |
| خانه | منوی بازشونده، دو پنل بنر، سه ستون مقایسه و فیلتر چسبان با کشوی موبایل | [خانه](theme-previews/khaneh/home-1440.webp) · [فهرست](theme-previews/khaneh/catalog-1440.webp) · [جزئیات](theme-previews/khaneh/product-1440.webp) | [خانه](theme-previews/khaneh/home-390.webp) · [فهرست](theme-previews/khaneh/catalog-390.webp) · [جزئیات](theme-previews/khaneh/product-390.webp) |

The eight public demos use dedicated banners and three locally served product photos each. Gallery thumbnails are compressed captures of the storefront itself. Entry animations and optional scroll-driven motion use CSS, respect reduced-motion preferences and require no storefront client runtime. Flower slides use native horizontal scrolling with snap points.

Newsletter signup, storing a gift message at checkout and downloading paid products require backend capabilities beyond the present section contract. Sormeh exposes the store’s contact and social links, and Golkhaneh explains how to pass a gift message through the current ordering channels. Product comparisons use the specifications already stored on each product.

### Bazaar marketplace layout (version 3)

Bazaar version 3 draws its own header, catalog, product detail and footer from the existing storefront contract. The masthead puts search between the store brand and support, followed by a category/navigation strip. Home uses a compact promotion, circular category links and scroll-snap shelves. The listing has four columns on desktop and two on phones, with category links, sorting and pagination. Product detail uses a gallery beside a summary and order panel, then specifications and related products.

The public demo and the gallery thumbnail use the version 3 storefront. The three demo products each have their own image. Merchant content is rendered from the existing section schema and image references. Versions 1 and 2 retain their original kit renderers. Seed the new version with `pnpm db:seed`.

| Screen | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Home | [Screenshot](theme-previews/bazaar/home-1440.webp) | [Screenshot](theme-previews/bazaar/home-390.webp) |
| Product listing | [Screenshot](theme-previews/bazaar/catalog-1440.webp) | [Screenshot](theme-previews/bazaar/catalog-390.webp) |
| Product detail | [Screenshot](theme-previews/bazaar/product-1440.webp) | [Screenshot](theme-previews/bazaar/product-390.webp) |

The product contract has a single price and no sales ranking or product publication date. Cards therefore show price and actual stock. Home shelves use editorial selection and categories.

The earlier kit refresh remains available as version 2 for each business theme. New stores start on the latest active version. Owners can preview and apply an update in **Appearance**. Publishing the draft makes the update visible to customers.

The creation form offers an illustrated gallery. Each link opens a sample storefront at `/themes/<key>`, using the same renderer as a real store. Sample artwork and products only belong to these demos. On a real version 2 storefront the home banner can use the first available product photo when the owner has not selected banner artwork.

## Theme-specific sections (9A)

* `coffee.openingHours` `{ title, body (lines "label: hours"), note }` - dotted-leader rows. Approved on home, about, contact.
* `fashion.sizeGuide` `{ title, intro, table ("a | b" lines, first line = header), note }` - an accessible table. Approved on products and about.
All text is rendered as escaped React text.

## Theme switching (9B)

A switch changes **one column**: `Store.templateVersionId` (and bumps `draftRevision`, because the draft renders differently). Nothing else is written - no page, section, product, category, media, setting, snapshot, published pointer or status. The section state (active / dormant / invalid) is *derived* from the stored JSON and the active theme on every read, so "becoming dormant" and "reappearing" need no data change and a round trip cannot lose anything.

* **Compatibility report** (`src/modules/pages/compat.ts`, pure): for every stored entry of every page (hidden pages included) the state under the current and under the target theme is computed with the editor's own `analyzePage`, so the report cannot disagree with what the editor will show. Labels: `stays_active`, `becomes_dormant`, `becomes_active`, `stays_dormant`, `stays_invalid` (**pre-existing**, never blocks), `becomes_invalid` (**new**, blocks), `invalid_becomes_active/dormant`. Required-section violations are listed per page (`missingRequired`, with `alsoMissingNow`) and block.
* **Blocking rule:** the switch is refused (`ThemeSwitchBlockedError`, full report) when it would introduce a new invalid entry (e.g. an extra copy of a type the target treats as a singleton) or leave a page without a type the target requires. Nothing is repaired automatically: the owner fixes the page under the current theme first. Pre-existing invalid data never blocks and is left exactly as stored (the Phase 8 recovery stays an explicit action).
* **Concurrency:** the report carries the `draftRevision` it was computed from. `switchTheme` runs inside `withStoreMutation` (ownership in SQL, store lock, revision bump), checks that the revision is exactly one behind, **re-computes the report under the lock** and only then writes the pointer (conditional on the previous pointer). A stale report or concurrent draft edit is a `ConflictError`; a switch to the current theme writes nothing and does not bump the revision.
* **Targets:** only the latest *active* version of an active theme key that also exists in the code catalog. When a store uses an older version of the same theme, the latest active version is a switch target. A newer DB version without code is unavailable.
* **Candidate-theme preview:** `/preview/<storeId>?theme=<key>` renders the draft with another theme. Owner-only (same ownership-in-SQL read and identical 404), read-only (no write call on that path, enforced by an architecture test), never reads published data, `noindex`/no-store like every preview, shows a banner "not applied", and carries `theme=` on its internal links. An unknown/inactive/malformed key shows a neutral notice.
* **Published storefront:** nothing a switch or a candidate preview does can reach it. The published storefront reads only the immutable `StoreVersion.snapshot` named by the published pointer, which carries its own `template {key, version}`. (There is no snapshot writer until phase 10; the tests publish by hand and compare output before/after.)
* **Media:** a switch touches no media row. Active, dormant and invalid sections all live in `Page.sections` and are matched by `isMediaReferenced`; **archived** sections (`Page.legacySections`, where the Phase 8 recovery moves invalid entries) are now matched too (a phase 8 gap closed in 9B). Nothing in the application removes archived entries, so their media stay protected indefinitely; a dormant section's media is released only by explicitly removing that dormant section.

## Home & Appliances theme and product specifications (9C)

### The `appliances` theme
Key `appliances`, version 1, display name "تمیز و کاتالوگی": a clean, technical visual direction (cool neutrals, the store's primary colour as the accent, white product tiles with the image *contained* rather than cropped, a bordered spec table). It is a theme, not a category: any business category can use it and a home-appliances store can use any theme. It implements all nine core sections (enforced by the shared theme contract tests) and registers like the others: `definition.ts` + catalog line + registry line + seed definition (`definitions.ts`). Existing themes, stores and seeds are untouched. The `home-appliances` category now suggests `appliances` first (still only a suggestion), and a store created without a category on this theme infers `home-appliances`.

* `appliances.serviceInfo` `{ title, items ("title: text" lines, at most 14 shown), note }` - warranty, delivery and after-sales points as plain text cards. Singleton; approved on home, about and contact. This is the only theme-specific section in 9C. A product comparison table (needs product ids inside section JSON that must stay valid when products are deleted) and a brand strip (needs media with reference protection) were considered and deliberately not built.

### Product specifications (`Product.specs`)
`specs` is an ordered JSONB array of `{ label, value }` text rows that belongs to the **product** (never to a theme, a section or a business category).

| Rule | Value |
|---|---|
| rows per product | at most **30** |
| label | 1-**40** characters |
| value | 1-**120** characters |
| labels | unique within a product (case-insensitive); no control characters; Persian letters normalised (`normalizeFa`) |
| default | `[]` (existing products are not rewritten) |

* **Migration `20261108093000_phase9c_product_specs`:** `ADD COLUMN "specs" JSONB NOT NULL DEFAULT '[]'` + `CHECK (jsonb_typeof(specs) = 'array' AND jsonb_array_length(specs) <= 30)`. A constant default makes it metadata-only on PostgreSQL 16: no row rewrite, every existing product reads as an empty list. The database only guarantees "an array of at most 30 elements"; element rules are enforced by the application on write and re-checked on read. Rollback = drop the column (only specs are lost).
* **Write vs stored schemas** (`src/lib/product-specs.ts`): the write schema normalises and limits; the *stored* schema only checks. `analyzeSpecs` classifies a stored value as valid or invalid (`not_an_array`, `too_many_rows`, `invalid_row`, `duplicate_label`) and never rewrites it.
* **Invalid stored specifications are never silently lost.** The original JSON is preserved byte for byte. The product list shows a "مشخصات نامعتبر" flag, the edit page shows a warning with the stored value, and the draft preview says how many products are affected (and renders them without specs). Editing any other field cannot touch them: the update path writes `specs` only when the patch carries them (`undefined` = untouched), and the form sends specs only for the two explicit intents `replace` and `clear` (the default for an invalid value is `keep`, which sends nothing). Repair is always the owner's explicit choice: "replace with new specifications" or "clear". Status changes, activation, image attachment and theme switches never touch specs either.
* **Presets** (`src/lib/spec-presets.ts`) are optional label suggestions ("add these rows, then fill in the values"; rows left without a value are not saved). They are never validation rules and are not tied to a business category: every store is offered every preset; a category only decides which are listed first.
* **Rendering** (`src/templates/engine/Specs.tsx`, one place for every theme): product listing cards show at most the **first two** rows, the detail page shows **all** rows, as a definition list of escaped React text (no HTML, no markdown, no links). No rows = no element at all (never an empty heading or list). All four themes render them with their own styling.
* **Storefront contract:** `storefrontProductSchema.specs` is optional with an empty default, so schemaVersion-1 data and snapshots written before specs existed stay valid (tested, including a stored snapshot). Invalid stored specs reach the contract as `[]`.
* **Search and filtering:** none in 9C (no storefront search exists). Later, exact label+value filters (e.g. brand) can use JSONB containment (`specs @> '[{"label":"برند","value":"..."}]'`, GIN-indexable). Numeric ranges would need typed attributes; `{label, value}` rows migrate to such a table by backfill.

### Snapshot size budget (phase 10 input)
The earlier planning estimate (~2.5 MB for 500 products) was wrong; the validated figures (recomputed from the real validators in `src/lib/product-specs.size.test.ts` and in a DB test) are:

| | per product | 500 products |
|---|---|---|
| **Worst case** (30 rows, 40/120-unit labels/values of 3-byte characters, compact JSON) | **15,121 bytes** | **7,560,500 bytes (~7.2 MiB)** |
| Same value in PostgreSQL's `jsonb::text` form (adds spaces after `:` and `,`) | 15,240 bytes | ~7.3 MiB |
| Typical (about a dozen short Persian rows) | under 1 KiB | under ~0.6 MB |

3 bytes per UTF-16 unit is the maximum JSON allows without escaping (BMP characters from U+0800); quotes/backslashes (2 bytes per unit) and astral characters (2 bytes per unit) are lighter. For perspective a product description can already weigh 15,000 bytes at its limit, so the worst case adds about the same again. All fields at their maximum (descriptions, specs, page sections) can approach ~17 MB for a full store.

**Is an explicit guard needed for Phase 10?** Not for specs on their own: they are bounded by the validators. But the combined worst case justifies a **snapshot-level size guard in Phase 10** (measure the serialized snapshot and refuse to publish above a documented ceiling, e.g. 20 MiB, with a clear owner-facing message) rather than restricting specs further. `SPECS_WORST_CASE_JSON_BYTES_PER_PRODUCT/STORE` are exported for that purpose. No snapshot writer exists yet, so nothing is enforced in 9C.

## Known limitations (9C)

* Specs are free text: no units, numeric types, ranges or storefront filtering; consistent labels depend on the owner (presets help).
* Spec values are not part of the dashboard product search.
* Only one theme-specific section for appliances; no comparison table or brand strip.
* The product form edits up to 30 rows with plain inputs (no drag-and-drop reordering; use delete and re-add).
* No snapshot size guard yet (recommended for phase 10, see above).

## Known limitations (9B)

* **Archived content has no owner-facing removal.** Entries archived by the Phase 8 recovery (`Page.legacySections`) are kept verbatim and their media references are protected, but nothing lets the owner review, restore or delete them. Media referenced **only** by archived entries therefore stays protected (and stored) indefinitely. By decision, nothing deletes archived content or media automatically, the protection is unchanged, and an explicit archived-content cleanup/recovery capability is recorded as future work (see the roadmap).

* The report is computed for the whole store at once; very large stores are not paginated (a store has at most 5 pages x 20 sections).
* Mixed states are possible by design: a store can keep dormant sections of several themes at once.
* Starter text, the new theme's `defaultSettings` and `defaultPages` are never applied by a switch (content is not rewritten).
* Version upgrades of a theme (coffee@1 -> coffee@2) are not offered.

## Known limitations (9A)

* Theme switching, the compatibility report and theme previews are phase 9B; the home-appliances theme and any product specification model are phase 9C (`Product.specs` is deliberately not added).
* The `home-appliances` category exists but has no dedicated theme yet (it suggests `general`).
* Seeds for a new theme are applied with `db:seed` (idempotent), not by a migration; this becomes a deployment step in phase 13.

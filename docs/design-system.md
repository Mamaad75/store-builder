# Design system of the platform UI

**Scope:** the platform's own screens, which are the landing page (`/`), sign-in, sign-up and recovery, the merchant dashboard and the platform admin. Storefront themes have their own tokens (`apps/web/src/templates/*`) so that each store can carry its own brand.

**Source of truth:** `apps/web/src/theme/tokens.ts`.
- The MUI theme (`apps/web/src/theme/theme.ts`) is built only from these tokens.
- Components import roles from `color`, `gradient` and `radius` (and the rest), never raw hex values.
- `apps/web/src/theme/design-tokens.test.ts` checks every contrast promise below. Changing a token that breaks one fails CI.

## Brand idea

We are a Persian tool that people trust with their shop and their money. The interface should feel **calm, clear and confident**: generous white space, one strong action colour, soft surfaces and no visual noise. Three colours carry the identity, and all three have familiar Persian names:

| Role | Name | Value | Use |
|---|---|---|---|
| Primary | Indigo (نیلی) | `#4f46e5` (hover `#4338ca`, pressed `#3730a3`) | Main buttons, links, the selected menu item, the focus ring |
| Secondary | Persian turquoise (فیروزه‌ای) | `#0f766e` (hover `#115e59`) | Secondary actions, positive and paid states, illustrations |
| Accent | Saffron (زعفرانی) | `#f59e0b`, on `#fffbeb` with text `#92400e` | **Decorative only**: badges, highlights, stars. Never text on white |

**Brand gradient:** indigo 600 to violet 600 (`gradient.brand`). Use it for the logo mark, the main call-to-action band and the auth brand panel. Use it once per screen at most.

## Colour roles

| Token | Value | Contrast | Use |
|---|---|---|---|
| `text` | `#0f172a` | 17:1 | Headings and body text |
| `textSecondary` | `#475569` | 7.6:1 | Descriptions and helper text |
| `textMuted` | `#64748b` | 4.8:1 on white | Captions and icons. Not for long text on the grey background |
| `textDisabled` | `#94a3b8` | — | Disabled controls only |
| `background` | `#f7f8fa` | — | The page |
| `surface` | `#ffffff` | — | Cards, forms and dialogs |
| `surfaceMuted` | `#f8fafc` | — | Table headers and quiet blocks |
| `surfaceInverse` | `#0f172a` | — | Dark bands and tooltips |
| `border` | slate 900 at 8% | — | Card and section borders |
| `borderStrong` | `#cbd5e1` | — | Input borders |
| `success` / `successSoft` | `#047857` / `#ecfdf5` | ≥ 4.5:1 | Paid, active, done |
| `warning` / `warningSoft` | `#b45309` / `#fffbeb` | ≥ 4.5:1 | Needs attention |
| `error` / `errorSoft` | `#b91c1c` / `#fef2f2` | ≥ 4.5:1 | Errors and destructive actions |
| `info` / `infoSoft` | `#0369a1` / `#f0f9ff` | ≥ 4.5:1 | Neutral notices |
| `focus` | `#4f46e5` | ≥ 3:1 | The 3px keyboard focus outline (`FOCUS_RING`) |

All text colours reach WCAG 2.2 AA (4.5:1) on both white and the page background, unless the table says otherwise. White text reaches 4.5:1 on primary, on secondary and on both ends of the brand gradient.

## Dashboard surfaces, charts and statuses

- **`surfaceTint` / `borderTint`** (`#fafbff` / `#d6dbf3`): a very faint indigo tint for dashboard panels (overview, trends, empty states, onboarding).
- **`chart.*`** series colours: indigo, green, turquoise, saffron, violet, cyan and red.
  - Each reaches at least 3:1 against white (graphical objects, WCAG 1.4.11).
  - Charts always print the numbers too, so colour is never the only way to read them.
  - Tooltips are dark (`chart.tooltipBg`) with light series markers.
- **`storeStatus.*`**: the store's publication badge (draft is slate, published is green, unpublished is saffron), each as text + soft background + dot.
- **`superAdmin`**: the platform super-admin chip (white text, 9:1).

## Store admin sidebar

**Decision:** labelled **groups**, with every page visible and one click away. Flyout sub-menus that open beside the sidebar were rejected for these reasons:
- **Phones:** our merchants mostly work on phones, and a flyout has no room there. The drawer would need a second, different pattern.
- **Discoverability:** a hidden second level makes pages hard to find (about 20 destinations, few enough to show).
- **Keyboard and screen readers:** groups are plain lists named by their visible label, so each group is announced by name.
- **One structure:** the desktop sidebar and the phone drawer share it.

**The groups:**

| Group | Pages |
|---|---|
| (no label: daily work) | داشبورد, سفارش‌ها, مشتری‌ها |
| محصولات و فروش | محصولات, دسته‌بندی‌ها, کدهای تخفیف |
| سایت و ظاهر | ظاهر, صفحه‌ها, وبلاگ, نظرات, قوانین و اطلاعات, انتشار, دامنه‌ی اختصاصی |
| پرداخت و ارسال | روش‌های پرداخت, روش‌های ارسال, پیامک سفارش |
| مالی و اشتراک | اشتراک‌ها, کیف پول, دعوت از دوستان |
| مدیریت فروشگاه | تیم, گزارش فعالیت‌ها, تنظیمات |
| راهنما | راهنما و پشتیبانی, درخواست پشتیبانی |

**Behaviour:**
- Items a role cannot use are hidden. A group left empty disappears with its label.
- The active page has a filled indigo icon tile and `aria-current="page"`.
- The `sidebar.*` tokens define the deep-indigo surface. Text reaches 4.5:1 and the white focus ring 3:1; both are tested.

## Tables and tabs (shared components)

**`components/ui/DataTable`** is the only table for lists.

- **Layout:**
  - a toolbar with search, filters and actions;
  - a clean table on desktop;
  - **one card per row on phones**, from the same markup with labels beside the values, so links and buttons exist once;
  - loading skeletons, an empty state, and an optional summary line.
- **Cells** are ready-made nodes. Server pages pass server-rendered content (links, forms), and client pages their own controls.
- **Search:**
  - `local`: lists loaded in full;
  - `remote`: debounced; Enter searches at once;
  - `url`: a plain GET form that works without JavaScript and keeps filters in the URL.
- **Pagination:**
  - `pages`: known page count;
  - `url`: page links;
  - `cursor`: newest-first keyset APIs. `useCursorPages` keeps the cursor of every visited page, so "previous" re-asks for exactly that page.
- **Helpers:**
  - `useLocalTable`: search and pages for small lists. Arabic kaf and yeh and Persian or Arabic digits match their Persian or Latin forms.
  - `InlineEditCell`: a value edited in the row itself. The pencil opens the field; Enter or the tick saves, Escape or the cross cancels. Product price and stock use it.
  - Row edit actions open the page's own dialog or detail page.
- **Used by:** orders, customers, products, discount codes, activity log, wallet, billing, and the platform's users, stores, admins, rates and invitations.
  - The product **variants editor** stays a form grid: it edits many cells at once and is not a list.

**`components/ui/AppTabs`** is the only tab bar.
- A soft segmented track; the selected tab is a raised white pill.
- An optional count or badge per tab.
- It scrolls sideways when the tabs do not fit, and keeps MUI's tablist roles and arrow-key navigation.
- Used by the order statuses, the review statuses and the store information pages.

## Typography

- **Body and UI text:** Vazirmatn (variable).
- **Headings h1–h4 and display text:** Estedad (variable). It is a Persian display face that gives headings character without hurting legibility.

Both fonts are self-hosted (OFL), so nothing is loaded from a third-party CDN. Both render Persian digits and the zero-width non-joiner (ZWNJ) correctly.

Persian script needs more vertical room than Latin. Body text uses a line height of **1.9**, and headings use **1.45–1.6**. Headings use no letter spacing.

| Style | Desktop | Phone | Weight | Font |
|---|---|---|---|---|
| display | 52 | 34 | 900 | Estedad |
| h1 | 36 | 28 | 800 | Estedad |
| h2 | 30 | 24 | 800 | Estedad |
| h3 | 24 | 20 | 700 | Estedad |
| h4 | 20 | 18 | 700 | Estedad |
| h5 | 18 | 17 | 700 | Vazirmatn |
| h6 | 16 | 16 | 700 | Vazirmatn |
| body1 | 16 | 16 | 400 | Vazirmatn |
| body2 | 14 | 14 | 400 | Vazirmatn |
| caption | 12 | 12 | 400 | Vazirmatn |
| button | 15 | 15 | 600 | Vazirmatn |

## Shape, elevation, spacing and motion

**Radius:** `xs` 6, `sm` 8, `md` 12 (the theme default), `lg` 16 (cards and dialogs), `xl` 24 (large panels), `pill` (marketing buttons and badges).

**Shadows** are slate-tinted, never pure black:
- `sm`: resting cards;
- `md`: hover;
- `lg`: raised cards;
- `xl`: hero mock-ups and dialogs;
- `brand`: an indigo glow, only under the main call-to-action.

**Spacing** uses an 8px unit (`theme.spacing(1)`). Marketing sections are 64px apart on phones and 96px on desktop. Page gutters are 16px on phones and 24–48px on desktop.

**Motion** is short and calm: 150 / 200 / 400 ms. Every transition and hover lift is switched off under `prefers-reduced-motion`.

## Components (MUI overrides in theme.ts)

- **Buttons:** no elevation and no uppercase transform, semibold, radius 10. Outlined buttons get a white fill so they sit well on tinted backgrounds.
- **Inputs:** white fill, a slate 300 border, radius 10. On the auth forms, a leading icon helps people recognise each field.
- **Cards and Paper:** outlined with `border`, radius 16. Dialogs are radius 16 with the `xl` shadow.
- **Focus:** every button-like control and link gets the 3px indigo `FOCUS_RING` with a 2px offset.
- **Alerts:** radius 12, using MUI's standard (soft) variant. The semantic colours above guarantee contrast.

## Writing

- Interface text is Persian and right-to-left.
- Write usernames, codes, card numbers and URLs left-to-right (`dir="ltr"`, or `<bdi>` inside a sentence).
- Show numbers with Persian digits (`toLocaleString("fa-IR")`), prices in tomans and dates in the Solar Hijri calendar.
- Buttons say what will happen («ساخت فروشگاه»), not «تأیید».

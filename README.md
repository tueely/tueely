# tueely &mdash; Tueely's SMB & Restaurant NPM Package

`tueely` is Tueely's open-source npm package for restaurants and other small businesses (SMBs). It gives a business its website, menu or catalogue, online ordering, delivery, bookings, a till and an admin. It runs on Cloudflare Workers, with one D1 database per business.

**[Get started](docs/GETTING-STARTED.md)** · [npm](https://www.npmjs.com/package/tueely) · [Live demo](https://demo.tuee.ly) · [Changelog](packages/tueely/CHANGELOG.md)

Everything is one npm package, `tueely`. Its features (the catalog, ordering, bookings and others) are modules inside it, not separate packages ([why](docs/ARCHITECTURE.md#one-package-many-modules)). A business's site installs it and adds its own config, theme and pages on top. It never copies or edits package code, so every site takes package fixes as a version bump.

> **Pre-alpha.** Any 0.x minor release may change the API.

## What's in the package

| Import | What it is | Runs in |
| --- | --- | --- |
| `tueely` | `defineConfig`, `defineModule`, `definePreset`, `resolveSite`; opening hours, contact details, prices and search-engine helpers | Anywhere |
| `tueely/server` | `createTueelyHandler` (the whole Worker, with `robots.txt`, `sitemap.xml` and redirects), `getTueely(context)` for loaders, `getSiteData` and `getPageMeta` for layouts and pages, settings, staff sign-in | Worker |
| `tueely/ui` | `SiteHeader`, `SiteFooter`, `Price`, `OpenStatus`, `HoursTable`, `ContactDetails`, `Announcement`, `JsonLd`, form fields | Browser and Worker |
| `tueely/admin`, `tueely/admin/server` | The admin's page frame and sections, for a module's or a site's own admin pages | Browser and Worker (`/server`: Worker) |
| `tueely/routes` | `tueelyRoutes(config)`: the enabled modules' pages, for `app/routes.ts` | Build |
| `tueely/vite` | `tueely()` Vite plugin | Build |
| `tueely/catalog` | The catalog module: items, categories, prices, sales, choices such as a size, sold-out, stock, barcodes, search, a page per item | Anywhere |
| `tueely/catalog/server`, `/ui` | `listCatalog`, `listFeaturedItems`, `searchCatalog`, tag filters, structured data, and `ItemCard`, for a site's own pages | Worker (`/ui`: browser and Worker) |
| `tueely/ordering` | Online ordering: cart, checkout with Stripe or pay in person, the order board, order history and sales, and options for delivery and a till ([guide](docs/ORDERING.md)) | Anywhere |
| `tueely/bookings` | Table or appointment requests, with times from the opening hours, and an inbox to confirm them | Anywhere |
| `tueely/enquiries` | A contact form, and optionally a quote form (catering, a big order), with an inbox | Anywhere |
| `tueely/gallery` | Photos the owner uploads, on a gallery page and anywhere on the site's own pages | Anywhere |
| `tueely/presets` | `restaurant()`, `retail()`: words, URLs and defaults for a kind of business | Anywhere |
| `tueely/theme.css` | Design tokens every package page is styled with | CSS |
| `npx tueely` | `tueely migrations` copies module migrations into a site; more commands to come | Your machine |

Every module also has a `/server` entry with its queries, for a site's own pages and loaders (`tueely/bookings/server`). Some have a `/ui` entry with components: `AddToCart` and `CartBar` in `tueely/ordering/ui`, `PhotoGrid` and `Showcase` in `tueely/gallery/ui`.

Modules use generic names (catalog, not menu). Presets supply each kind of business's words and URLs, so the same module is a restaurant's Menu at `/menu` and a shop's Products at `/products`.

## A site, in short

```ts
// tueely.config.ts
import { defineConfig } from "tueely";
import { catalog } from "tueely/catalog";
import { restaurant } from "tueely/presets";

export default defineConfig({
  site: {
    name: "Example Café",
    url: "https://example.com",
    currency: "CAD",
    timezone: "America/Toronto",
    contact: { phone: "+1 416 555 0123", address: { street: "12 Example Street", city: "Toronto", region: "ON" } },
    hours: { mon: "closed", tue: "08:00-16:00", sat: "09:00-14:00" },
  },
  preset: restaurant(),
  modules: [catalog()],
});
```

```ts
// app/routes.ts
export default [index("routes/home.tsx"), ...tueelyRoutes(config)] satisfies RouteConfig;

// workers/app.ts
export default createTueelyHandler({ config, build: () => import("virtual:react-router/server-build") });
```

With `admin: true`, the site also gets an admin for the owner and staff, at `/admin` ([how sign-in works](docs/ADMIN.md)).

[Getting started](docs/GETTING-STARTED.md) has every file a site needs, and the steps from an empty folder to a live site: its D1 database and tables, the admin's secrets, and deploying. See one running at [demo.tuee.ly](https://demo.tuee.ly).

## Working on the package

You need Node 24 or newer and pnpm 12 (`npm install -g pnpm@12`).

```bash
pnpm install
pnpm check                      # boundaries, build, typecheck, tests, and the package as npm would get it
pnpm new-module gift-cards      # a new module: src/modules/gift-cards, its migrations and its entry point
pnpm changeset                  # describe your change for the changelog (needed for any change to packages/)
```

| Folder | What's in it |
| --- | --- |
| `packages/tueely/src/core` | Config, modules, presets, wording. No React, no Node, no Cloudflare. |
| `packages/tueely/src/server` | The Worker handler, request context, D1, settings, staff sign-in |
| `packages/tueely/src/ui` | Shared components |
| `packages/tueely/src/admin` | The admin's frame, sign-in and its own pages: team, hours, settings, activity |
| `packages/tueely/src/modules/<name>` | One folder per module: definition, queries, pages |
| `packages/tueely/src/presets` | Restaurant, retail |
| `packages/tueely/src/routes`, `vite`, `cli`, `node` | Build-time and command-line code |
| `packages/tueely/src/testing` | Helpers for the package's tests. Not published. |
| `packages/tueely/migrations/<module>` | Numbered SQL per module |
| `scripts/` | `check-boundaries`, `new-module`, `approve-staged` |
| `docs/` | [Getting started](docs/GETTING-STARTED.md), [how it fits together](docs/ARCHITECTURE.md), [the admin and sign-in](docs/ADMIN.md), [ordering](docs/ORDERING.md), [migrations and upgrades](docs/MIGRATIONS.md), [how releases work](docs/RELEASING.md) |

## Licence

[MPL-2.0](LICENSE). If you change a file of the package and distribute it, you share that file's source. Your own files (a site's config, pages, theme or a private module) can use any licence.

The Tueely name and logo aren't covered by the licence.

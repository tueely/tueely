# tueely &mdash; Tueely's SMB & Restaurant NPM Package

`tueely` is Tueely's open-source npm package for restaurants and other small businesses (SMBs): shops, salons, schools, charities. It gives a business a finished website, with its menu, catalogue or classes, online ordering, delivery and shipping, bookings, forms, events, a blog, a till and an admin to run it all. It runs on Cloudflare Workers, with one D1 database per business.

![The default website: the business's name painted across the top in the brand colour, over a photo of a pizza oven](docs/images/site.webp)

**[Get started](docs/GETTING-STARTED.md)** · [npm](https://www.npmjs.com/package/tueely) · [Live demo](https://demo.tuee.ly) · [Changelog](packages/tueely/CHANGELOG.md)

Everything is one npm package, `tueely`. Its features are modules inside it, not separate packages ([why](docs/ARCHITECTURE.md#one-package-many-modules)), and a site has the ones it lists. The design is in the package too. A business's site is a config, its colours, its logo and photos, and a few files that only import. It never copies or edits package code, so every site takes fixes and new features as a version bump.

> **Pre-alpha.** Any 0.x minor release may change the API.

## Features

Each is a module. A site lists the ones it wants, and the owner can switch any of them off and on again in the admin. The pages, the menu, the home page and the admin are put together from what's on. [Every feature, with its options and tables](docs/FEATURES.md).

| Import | What it gives a business |
| --- | --- |
| `tueely/website` | The home page, a page for visiting, questions and answers, a help button, and any page the owner puts together from sections |
| `tueely/catalog` | What it sells: photos, prices, sales, choices such as a size, sold out, stock, barcodes, search |
| `tueely/ordering` | A cart, checkout for pickup with Stripe or paying in person, the order board, history and sales, and optionally delivery, sending by post and a till ([guide](docs/ORDERING.md)) |
| `tueely/bookings` | Tables or appointments, with times from the opening hours, and a diary to confirm them |
| `tueely/services` | What it does, or the classes and camps it runs, with prices, days and whether there's room |
| `tueely/events` | What's on, with sign-up until it's full |
| `tueely/blog` | Posts from several writers, with review, scheduling and older versions ([guide](docs/BLOG.md)) |
| `tueely/gallery` | Photos the owner uploads |
| `tueely/reviews` | What customers say, read before it goes up |
| `tueely/enquiries` | A contact form, and optionally one to ask for a price, with an inbox |
| `tueely/forms` | Forms the owner writes: registering, volunteering, a special request, with the answers in one place |
| `tueely/channels` | What it posts on Telegram and YouTube, on its own site by itself: classes to listen to, videos, photos, files and live sessions ([guide](docs/CHANNELS.md)) |
| `tueely/giving` | A page to support the place: amounts, goals, bank details, other ways to help |
| `tueely/sharing` | Flyers and cards people send to friends or print |
| `tueely/loyalty` | A stamp card on a customer's phone |
| `tueely/jobs` | Open jobs, and applications |
| `tueely/newsletter` | A list of people who want news |
| `tueely/insights` | How many people visit and what they look at, without cookies |

Modules use generic names (catalog, not menu). A preset supplies each kind of business's words and addresses, so the same module is a restaurant's Menu at `/menu` and a shop's Products at `/products`, and what a salon offers as services are a school's Programs.

Anything on a site can be [saved as a picture](docs/PICTURES.md) in its own look, to post where a link does nothing or to print, with a short address to type on it.

## The rest of the package

| Import | What it is | Runs in |
| --- | --- | --- |
| `tueely` | `defineConfig`, `defineModule`, `definePreset`, `resolveSite`; opening hours, contact details, prices and search-engine helpers | Anywhere |
| `tueely/site` | The default root layout: the page's `<html>`, header, footer, cart and error pages, for `app/root.tsx`. Its loader is in `/server`, and `app/entry.server.tsx` in `/entry-server` | Browser and Worker |
| `tueely/routes` | `tueelyRoutes(config)`: every page of the features listed, for `app/routes.ts` | Build |
| `tueely/server` | `createTueelyHandler` (the whole Worker, with `robots.txt`, `sitemap.xml` and redirects), `getTueely(context)` for loaders, `getPageMeta` for pages, settings, staff sign-in | Worker |
| `tueely/presets` | `restaurant()`, `retail()`, `appointments()`, `school()`: words, addresses and defaults for a kind of business | Anywhere |
| `tueely/features` | `listFeatures()` and `createModules()`, for anything that offers a choice of features | Anywhere |
| `tueely/ui` | The components the package's pages are made of, for a page of a site's own | Browser and Worker |
| `tueely/admin`, `tueely/admin/server` | The admin's page frame, panels and charts, for a module's or a site's own admin pages | Browser and Worker (`/server`: Worker) |
| `tueely/vite` | `tueely()` Vite plugin | Build |
| `tueely/theme.css` | The design tokens and styles every page is drawn with | CSS |
| `tueely/themes/*.css` | Ready-made looks: `marigold`, `harbour`, `orchard`, `brick`, `plum`, `rose`, `coal` ([guide](docs/WEBSITE.md)). Each brings the typefaces in `tueely/fonts.css` | CSS |
| `npx tueely` | `tueely migrations` copies module migrations into a site, and `tueely sample` writes a made-up business to fill a new one with | Your machine |

Every module also has a `/server` entry with its queries, for a site's own pages and loaders (`tueely/bookings/server`). Those with something to draw have a `/ui` entry: `FeaturedItems` in `tueely/catalog/ui`, `AddToCart` in `tueely/ordering/ui`, `PhotoGrid` in `tueely/gallery/ui`.

## A site, in short

```ts
// tueely.config.ts: which business it is, and what its site has
import { defineConfig } from "tueely";
import { blog } from "tueely/blog";
import { catalog } from "tueely/catalog";
import { ordering } from "tueely/ordering";
import { restaurant } from "tueely/presets";
import { website } from "tueely/website";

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
  modules: [catalog(), ordering(), blog(), website()],
  admin: true, // the admin at /admin, for the owner and staff
  settings: { "catalog.layout": "list" }, // the menu as a list, until the owner chooses otherwise
});
```

```css
/* theme.css: how it looks */
@import "tailwindcss";
@import "tueely/theme.css";
@import "tueely/themes/harbour.css";

@theme {
  --color-primary: #0f766e;
}
```

The rest only imports from the package, and is the same in every site:

```ts
// app/root.tsx
import "../theme.css";
export { default, ErrorBoundary, Layout, meta } from "tueely/site";
export { loader } from "tueely/site/server";

// app/routes.ts
export default tueelyRoutes(config);

// workers/app.ts
export default createTueelyHandler({ config, build: () => import("virtual:react-router/server-build") });
```

![The admin's home page: what needs an answer, today's sales, and a chart of the last two weeks](docs/images/admin.webp)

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
| `packages/tueely/src/core` | Config, modules, presets, wording, roles, the look. No React, no Node, no Cloudflare. |
| `packages/tueely/src/server` | The Worker handler, request context, D1, settings, staff sign-in |
| `packages/tueely/src/ui` | Shared components |
| `packages/tueely/src/site` | The default root layout: header, footer, cart and error pages |
| `packages/tueely/src/admin` | The admin's frame, sign-in and its own pages: home, look, business details, features, team, hours, settings, email, activity |
| `packages/tueely/src/modules/<name>` | One folder per module: definition, queries, pages |
| `packages/tueely/src/presets` | Restaurant, retail, appointments, school |
| `packages/tueely/src/features` | The list of every feature, for choosing them by name |
| `packages/tueely/src/samples` | The made-up businesses `tueely sample` writes |
| `packages/tueely/src/routes`, `vite`, `cli`, `node` | Build-time and command-line code |
| `packages/tueely/src/testing` | Helpers for the package's tests. Not published. |
| `packages/tueely/migrations/<module>` | Numbered SQL per module |
| `packages/tueely/theme.css`, `themes`, `fonts` | The design tokens, the ready-made looks, and the typefaces |
| `scripts/` | `check-boundaries`, `new-module`, `approve-staged`, `bayon-accents` |
| `docs/` | [Getting started](docs/GETTING-STARTED.md), [the features](docs/FEATURES.md), [the website and its look](docs/WEBSITE.md), [the blog](docs/BLOG.md), [channels from Telegram and YouTube](docs/CHANNELS.md), [pictures of posts](docs/PICTURES.md), [the admin and sign-in](docs/ADMIN.md), [email](docs/EMAIL.md), [ordering](docs/ORDERING.md), [how it fits together](docs/ARCHITECTURE.md), [migrations and upgrades](docs/MIGRATIONS.md), [how releases work](docs/RELEASING.md) |

## Licence

[MPL-2.0](LICENSE). If you change a file of the package and distribute it, you share that file's source. Your own files (a site's config, pages, theme or a private module) can use any licence.

The typefaces and icons in the package have licences of their own, listed in [THIRD-PARTY-NOTICES.md](packages/tueely/THIRD-PARTY-NOTICES.md). The Tueely name and logo aren't covered by the licence.

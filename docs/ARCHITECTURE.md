# How Tueely fits together

Two parts:

| Part | What's in it | Who changes it |
| --- | --- | --- |
| **The package** (this repo, MPL-2.0) | The npm package `tueely` | Changes that help every business |
| **A site** | One business's folder: a small React Router app that installs `tueely` | Changes that make one business look and read like itself |

A site installs `tueely` like any other dependency. All behaviour lives in the package. The site holds only what's different about that business: config, theme tokens, a few pages of its own, a logo. Its content (menu, prices, hours, orders) lives in its own D1 database. Tueely keeps the sites it runs for its clients in one private repo, one folder each, but a site anywhere works the same way.

```
                     tueely (npm)                                   a site
 ┌──────────────────────────────────────────────┐   ┌───────────────────────────────────────┐
 │ core      defineConfig, defineModule,        │   │ tueely.config.ts  modules, preset,    │
 │           presets, wording, resolveSite      │◀──│                   wording, paths, nav │
 │ server    createTueelyHandler, getTueely,    │   │ theme/tokens.css  colours, fonts      │
 │           settings, D1, staff sign-in        │   │ app/routes/*.tsx  own pages           │
 │ ui        SiteHeader, Price, …               │   │ app/root.tsx      frame               │
 │ admin     its frame, team, hours, settings   │   │ workers/app.ts    one line: the       │
 │ modules   catalog, ordering, bookings,       │   │                   package's handler   │
 │           enquiries, gallery                 │   │ public/           logo, images        │
 │ presets   restaurant, retail                 │   │ migrations/       generated           │
 │ routes, vite, cli   build-time glue          │   │ wrangler.jsonc    Worker, D1, domain  │
 └──────────────────────────────────────────────┘   └───────────────────────────────────────┘
```

## Why TypeScript and npm

Where the code runs decides the language, and the language decides the registry:

- Pages run in the browser, which only runs JavaScript. Every feature has a browser half, so part of it is JavaScript whatever the server is written in.
- The server is a Cloudflare Worker. TypeScript is its main language, and React Router and Vite, which build and serve every site, are JavaScript.
- With one language end to end, a loader and the page it feeds share types, and a type like `Order` is written once.

npm is where JavaScript packages are published and what a site's build installs from. Python would mean a different architecture: one hosted backend that every site calls over HTTP, with a JavaScript front end on top. Tueely is instead a library that each site installs.

## One package, many modules

`tueely` is one package. Its features (the catalog, ordering, bookings and others) are modules inside it. Each module is an entry point (`tueely/catalog`), not a package of its own.

| | One package, many modules (Tueely) | Many packages |
| --- | --- | --- |
| Installing | `pnpm add tueely` | One install per package, at versions that work together |
| Versions | One number: a site is "on 0.4.2", and everything in it was tested together | One per package, plus a record of which versions work together |
| Releasing | One changeset, one release, one upgrade PR per client | A change to shared code releases several packages together |
| Changing shared code | One commit | A breaking release of one package, then updates to the others |
| Keeping parts apart | `scripts/check-boundaries.mjs` | Built in: a package can only use another's exports |
| What a site bundles | Only the modules its config lists | Only the packages it installs |
| At runtime | One Worker | One Worker |

The last two rows are the same either way. A site bundles only the modules it enables, so a big package doesn't make a big site. At runtime everything a site installed is bundled into one Worker, so packages change how code is versioned and installed, not how it runs.

### When a part becomes its own package

Only when something must be installable, or upgradable, without the rest:

- **It runs somewhere else.** Code that runs only on a developer's machine, like a scaffolding tool with heavy dependencies, or a till that has to work offline on a device. [make-plural](https://github.com/eemeli/make-plural) splits this way: the package that ships to browsers has no dependencies, and the compiler and CLI that generate it are separate packages.
- **It pulls in a large dependency most sites don't want**, such as a provider's SDK.
- **Someone outside Tueely needs it on its own**, without the rest of `tueely`.
- **Clients regularly need different versions of different modules**, and [shipping changes switched off](#changing-a-module-clients-already-run) isn't enough.

A feature being big, or having screens for different people, isn't a reason. A separate package goes under the `@tueely/` scope, and a module inside it sets `package: "@tueely/<name>"` in its definition. [RELEASING.md](RELEASING.md) covers the npm setup a new package needs.

## Inside the package

The package is one version, but its folders are layered, and `scripts/check-boundaries.mjs` enforces the layers on every `pnpm check`:

| Folder | May import | Why |
| --- | --- | --- |
| `core` | nothing | Pure data and functions. Runs anywhere, tests in milliseconds. |
| `server` | core, react-router | Runs in the Worker. Never reaches the browser bundle. |
| `ui` | core, react, react-router | Runs in the browser and the Worker. No database code. |
| `presets` | core | Only words, paths and defaults. |
| `admin` | core, server, ui, react, react-router | The admin's frame, sign-in, and the pages every site gets: team, hours, settings, activity. Modules add their pages to it. |
| `modules/<name>` | core, server, ui, admin, and the modules it declares in `requires` / `enhances` | One feature end to end: definition, queries, pages, migrations. |
| `routes`, `vite`, `cli`, `node` | core, node built-ins, vite | Build time and your machine only. |
| `testing` | core, server, node built-ins, react, react-router | Helpers for the package's own tests: a SQLite database with every migration, a request context, a page rendered as the Worker would. Not published. |

Other folders import a folder only through its entry files, which are also the package's entry points: `index.ts` for most folders, a module's `index.ts`, `server.ts` and `ui.ts` (`tueely/catalog`, `tueely/catalog/server`, `tueely/catalog/ui`), and the admin's `index.tsx` and `server.ts`. That way, if a part ever has to become its own package ([when that is](#when-a-part-becomes-its-own-package)), splitting it out is a move, not a rewrite.

## A module

A module is a folder in `src/modules/<name>/` plus `migrations/<name>/`, published as the entry point `tueely/<name>`. Its `defineModule({...})` declares:

- **settings** with defaults, stored in `core_settings`. One with a `label` and an `input` (a switch, a number, an amount of money, a percentage, text or a choice) appears on the admin's settings page, and is checked before it's saved.
- **vocabulary**: every word it shows, under its own keys, which presets and clients can override
- **permissions**: what it lets staff do, and which roles may by default (`"ordering.refunds": { label, roles: ["manager"] }`). The owner can change that on the team page.
- **routes**: pages with a stable id (`catalog.index`) and a default path, which presets and clients can move. A route's `area` says who it's for: the public site, the admin (inside its frame), a full-screen staff page such as the till, or an API. Admin, staff and API pages, and site pages marked `private` such as a customer's order, are kept out of caches and search engines.
- **nav** links for the site, **adminNav** links for the admin (each with the permission it needs, and a count such as new orders), **sitemapPaths** for pages that come from the database, **migrations**, and `requires` / `enhances` on other modules

Names are generic (catalog, not menu). The restaurant preset turns the catalog into "Menu" at `/menu`, and the retail preset into "Products" at `/products`. Most sites today are restaurants, so the restaurant preset is where the polish goes first. The modules underneath stay general.

### Where module lines go

Draw them around data, not around screens or the people who use them. A customer's cart, the kitchen's order board and the owner's list of orders are three screens of one module, `ordering`, because all three read and change the same orders. As three modules, every change to how an order moves through its statuses would have to touch all three.

Before starting a module, check it against these questions:

| Question | If the answer is no |
| --- | --- |
| **Data:** does it own tables no other module writes to? | It's a page or a setting of the module that owns that data. |
| **Off switch:** would some sites that run the module it builds on leave it off? | It's part of that module. Every site that takes orders needs to see them, so the order board is part of `ordering`. |
| **Name:** is there a word for it that no single kind of business owns? | It's probably one business's need. A restaurant's "Kitchen" is a shop's "Packing": both are the order board, named by the preset. |
| **Count:** have at least three clients needed it? | Build it in the client that needs it: its own pages, or a module of its own (`package: "."`). |

When a third client needs something, build the module from the real versions: what they share becomes the module, and what differs becomes settings, wording or slots.

As modules grow, watch for:

- **Too broad:** a setting that changes the flow rather than a value (a `requireTableNumber` switch is fine; a `mode` that runs different code for restaurants and salons is two modules), a setting, column or branch only one client uses, or a fix for one client breaking another.
- **Too narrow:** a module with no tables of its own, or one only a single client has enabled after a few months.

Planned: a report of which sites enable which modules and change which settings. A module only one client enables goes back into that client. A default every client overrides is the wrong default.

### How modules work together

A site runs as one Worker with one D1 database. Every enabled module's pages, loaders and queries are bundled into that Worker, so modules call each other's functions directly and nothing goes over the network.

- **Data:** a module's tables start with its name (`ordering_`), and only that module writes to them. Other modules and client pages use its server functions (`tueely/<name>/server`), not its tables.
- **Code:** a module may import another only if it lists it in `requires` (can't work without it) or `enhances` (adds extras when it's there, checked with `site.has()`). `pnpm check` refuses anything else.
- **Events (planned):** hooks let a module react to another without that module knowing about it. For example, `ordering` announces that an order was placed, and a receipt printer add-on listens.
- **Extras:** `catalog` enhances `ordering`, so with ordering on, the catalog's pages get Add buttons and a cart. `ordering` enhances `bookings`, so with both on, the order board lists today's bookings.
- **Live screens:** the order board checks for new orders every 15 seconds, which is enough for a small business. If that isn't fast enough, a Durable Object can push updates over WebSockets.

### Changing a module clients already run

Every module ships in the same version, so a client can't take a new catalog page without also getting the ordering changes released before it. That only works if upgrading is safe, which gives one rule:

**A change to existing behaviour that a client might not want ships switched off.** After upgrading, a site works as it did before until someone turns the change on.

| The change | How it ships |
| --- | --- |
| New behaviour the owner should control | A setting whose default keeps the old behaviour |
| New behaviour a developer should control | An option in the config, such as `catalog({ stock: true })`, off by default |
| A new look for one client | That client's own tokens or pages. No package release. |
| A bug or security fix | On for everyone. A wrong total isn't a preference. |

- **Turning it on:** set it in the admin, or for one client under `settings` in `tueely.config.ts`.
- **Changing a default later** changes every site that never set it, so treat it as a breaking change. In the upgrade pull request, clients that want the old behaviour set it in their config.
- **Switches don't stay forever.** Each one is a second version of the code to test. Once no client uses the old behaviour, remove the switch in a breaking release.

The rule covers behaviour, not code: every client still gets the new code. This assumes all clients move to the latest version eventually. If clients start regularly refusing updates, that's a reason to look at [separate packages](#when-a-part-becomes-its-own-package) again.

In an emergency, a fix can be released for an older version (0.4.1 after 0.5 is out). The release workflow doesn't support that today, because it only publishes from `main`. It would also need its own dist-tag so `latest` doesn't move back, and it can't contain migrations.

### The admin is not a module

The admin is part of the package: sign-in, staff roles and permissions, its frame, and the pages every site gets: the team, opening hours, a settings page built from every module's `settings`, and the activity log. Each module adds its own admin pages and links, and its `permissions` decide who sees them. A separate dashboard module would have to import every other module and change whenever any of them did. [ADMIN.md](ADMIN.md) covers turning it on, the ways to sign in, and the secrets each needs.

## A request

1. `workers/app.ts` is `createTueelyHandler({ config, build })`. At startup it resolves the config once: module order, final paths, final wording, setting defaults.
2. Per request, it first answers what needs no page: a redirect from the config's `redirects`, `/robots.txt`, `/sitemap.xml`, and, with the admin on, `/manifest.webmanifest`.
3. Otherwise it puts `{ site, db, settings, env, waitUntil, mode }` on React Router's request context and hands over to React Router. Admin, staff, API and private pages come back marked `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
4. Any loader, the package's or the client's own, calls `getTueely(context)` to get the database, settings and wording. Client pages call the same module query functions as package pages (`listFeaturedItems`), so a custom home page doesn't need its own SQL.
5. Pages render with theme-token classes only (`bg-primary`, `text-muted-foreground`), so the client's `tokens.css` restyles package pages and client pages alike.

## Site details: hours, contact and search engines

A business's details are part of its config, under `site`: `description`, `url`, `image` (the picture in link previews), `contact` (address, phone, email) and `hours`. Everything that shows them reads them from there, so a site writes them once:

| What a visitor or search engine sees | Drawn by | Data from |
| --- | --- | --- |
| "Open now · until 10:00 p.m." | `<OpenStatus>` from `tueely/ui` | `getSiteData(context, request).hours.status` in the root loader |
| The week's hours, today in bold | `<HoursTable>` | `getSiteData(...).hours` |
| Address with a directions link, phone, email | `<ContactDetails>` | `getSiteData(...).contact` |
| The business in search results | `<JsonLd>` in the root layout | `getSiteData(...).structuredData` |
| A page's title, description and link preview | the page's `meta` export | `getPageMeta(context, request, { title })` in its loader |
| A notice at the top of every page ("Closed for Christmas Day") | `<Announcement>` | `getSiteData(...).announcement`, set on the admin's settings page |
| `/robots.txt` and `/sitemap.xml` | `createTueelyHandler` | the config's pages, and pages modules list from the database, such as each product's; the config's `sitemap` function adds a site's own |
| Old addresses sent on to new ones | `createTueelyHandler` | the config's `redirects` |
| The app on a home screen, for staff at the till | `createTueelyHandler`, with the admin on | the site's name, `themeColor` and `logo`; shortcuts to the staff's pages |

- **Hours** are text in the site's `timezone`: `"11:30-14:30, 17:00-22:00"`, `"17:00-01:00"` for past midnight, `"closed"`. `resolveSite` checks them, and `tueelyRoutes(config)` calls it during the build, so a typo fails `pnpm build` with a message saying what's wrong instead of showing wrong hours.
- **Open or closed** is worked out in the loader when the page is served, not in the browser, so the HTML from the Worker and the page after hydration always agree.
- **Words** such as "Open now" and "Get directions" are `core.*` keys, changed under `vocabulary` like any module's.
- **The logic is plain functions in core** (`parseOpeningHours`, `openStateAt`, `describeHours`, `describeContact`, `pageMetaTags`, `businessStructuredData`). Components only draw what those return, so a site that wants a different look writes its own component from the same data.
- **Catalog pages** add their own structured data: a `Menu` for food businesses, an `OfferCatalog` for others, with prices and sold-out items.
- **The owner's hours:** with the admin on, the owner changes the week's hours and adds special days (a holiday, a short day) on its hours page. The config's hours are where they start. Contact details are still only in the config.
- **Redirects** (`redirects: { "/menu.html": "/menu" }`) send an old site's addresses on with a 301, keeping the query string. `resolveSite` refuses one that would hide one of the site's own pages.
- **`themeColor`** colours a phone's browser bar, and the app's once it's on a home screen.

## Customising a client: the rungs

| Rung | Where | Survives package upgrades |
| --- | --- | --- |
| 1. Content and settings | Admin (D1) | Always |
| 2. Config: modules, preset, wording, paths, nav | `tueely.config.ts` | Unless a key is renamed (a breaking change, listed in the changelog) |
| 3. Design tokens | `theme/tokens.css` | Unless a token is renamed |
| 4. Own pages | `app/routes/` | Yes, but they use package queries and components, which can change on a minor |
| 5. Own frame | `app/root.tsx` | Same as 4 |
| 6. A module of its own, for settings and words the owner changes | `package: "."` in `tueely.config.ts` ([example](ADMIN.md#text-on-the-sites-own-pages)) | Yes |
| 7. Slots, hooks, page overrides | Not built yet | Designed to, once they exist |

**No forking the package for one client.** If a client needs something these rungs can't give, it becomes a package feature, a setting or a slot that every client gets.

### A completely different design

There's no separate starter template for a site that wants its own design. It would mean copying the package's pages into the client to edit, which forks them, and package fixes would stop reaching that client. Most redesigns fit in rungs 3 to 5. For the rest, a page override (rung 7) points a route id, such as `catalog.index`, at the client's own file. That file gets its data from the same module server functions the package's page uses and supplies its own markup. Cart and checkout logic then keeps upgrading with the package, whatever the pages look like.

This only works if package pages keep data code separate from markup. Every package page gets its data and makes its changes through functions on its module's `/server` entry, as the catalog page does with `listCatalog`. Page overrides get built when the first client needs one.

## Migrations

Modules ship numbered SQL (`migrations/catalog/0001_init.sql`). `tueely migrations`, run in a client, copies the SQL for every enabled module into the client's `migrations/` folder as `0002_catalog__0001_init.sql`, with a header naming its source. Wrangler then applies and records them like any D1 migration. Shipped migrations never change: `tueely migrations` refuses one that was edited, renamed or deleted, and a change always goes in the next number.

A client's database is migrated before its new code is deployed, so every migration must also work with the previous release's code. [MIGRATIONS.md](MIGRATIONS.md) covers upgrading a client, changing or removing columns safely, and what happens when a client skips versions, goes back a version or switches a module on or off.

## Development and release

- **Locally**, a site can link to a checkout of this repo instead of npm, so package and site changes can be made together ([RELEASING.md](RELEASING.md#4-trying-a-change-in-a-site-before-its-released)). `pnpm build` in the package, then refresh.
- **In production**, each site pins an exact package version. A release is staged by CI and approved by a person with 2FA (see [RELEASING.md](RELEASING.md)). Sites upgrade one at a time, a few early ones first.

## Where it goes next

The admin and staff sign-in, `ordering` (with Stripe, delivery and the till), `bookings`, `enquiries` and `gallery` are in the package ([ORDERING.md](ORDERING.md), [ADMIN.md](ADMIN.md)). Next, roughly in order, each shown on the demo site ([demo.tuee.ly](https://demo.tuee.ly)) first:

1. **CI on a real site.** CI builds the demo site against every package PR, so a change that breaks sites fails before release.
2. **Telling people:** an email or a text when an order or booking comes in, and to the customer when it's ready or confirmed.
3. **Then, as sites need them:** delivery zones drawn on a map, a blog, slots, hooks and page overrides for client-specific pieces, more presets (salon, services).

# How Tueely fits together

Two parts:

| Part | What's in it | Who changes it |
| --- | --- | --- |
| **The package** (this repo, MPL-2.0) | The npm package `tueely` | Changes that help every business |
| **A site** | One business's folder: its settings, and which version of `tueely` it's on | Changes that make one business look and read like itself |

A site's folder is only settings. All behaviour and the whole design live in the package: every page, the frame around them, the admin, and the app and the Worker they run in. The folder says what's different about one business: its name and addresses, what it calls things, which features it starts with, its colours, a logo. Its content (menu, prices, hours, posts, orders) lives in its own D1 database, and its photos and files in its own R2 bucket.

Every business has [two sites](DEV-AND-PROD.md): one to try things on and the real one, each with a Worker, a database and a bucket of its own. They run the same code from the same folder. Tueely keeps the sites it runs for its clients in one private repo, one folder each, but a site anywhere works the same way.

```
                     tueely (npm)                                   a site
 ┌──────────────────────────────────────────────┐   ┌───────────────────────────────────────┐
 │ core      defineConfig, defineModule,        │   │ tueely.config.ts  name, addresses,    │
 │           wording, resolveSite               │◀──│                   features, what      │
 │ server    createTueelyHandler, getTueely,    │   │                   things are called   │
 │           settings, D1, sign-in, copying     │   │ theme.css         a look, and its own │
 │ ui        SiteHeader, Sign, Price, …         │   │                   colours             │
 │ site      the frame around every page        │   │ public/           logo, photos        │
 │ admin     its frame, look, team, settings, … │   │ migrations/       copied by the       │
 │ modules   catalog, ordering, bookings, blog, │   │                   command             │
 │           forms, website, … (18 in all)      │   │ package.json      the version         │
 │ features  all of them, to choose from        │   └───────────────────────────────────────┘
 │ presets   restaurant, retail, school, …      │                      │ tueely dev, deploy
 │ samples   example content                    │                      ▼
 │ cli       the tueely command                 │   ┌───────────────────────────────────────┐
 │ routes, vite   build-time glue               │   │ .tueely/dev and .tueely/prod          │
 └──────────────────────────────────────────────┘   │ the app, the Worker and where each    │
                                                    │ runs, written anew every time         │
                                                    └───────────────────────────────────────┘
```

The command writes what's the same for everyone: a React Router app whose files only import from the package, the Vite config, and the Worker's config with its names, database, bucket and addresses ([`src/cli/shell.ts`](../packages/tueely/src/cli/shell.ts)). It then runs React Router, Vite and Wrangler on that. So when the way sites are built changes, the package changes and no site's folder does. A site that needs code of its own can [keep an app folder](OWN-APP.md) in its place.

## Why TypeScript and npm

Where the code runs decides the language, and the language decides the registry:

- Pages run in the browser, which only runs JavaScript. Every feature has a browser half, so part of it is JavaScript whatever the server is written in.
- The server is a Cloudflare Worker. TypeScript is its main language, and React Router and Vite, which build and serve every site, are JavaScript.
- With one language end to end, a loader and the page it feeds share types, and a type like `Order` is written once.

npm is where JavaScript packages are published and what a site's build installs from. Python would mean a different architecture: one hosted backend that every site calls over HTTP, with a JavaScript front end on top. Tueely is instead a library that each site installs.

## One package, many modules

`tueely` is one package. Its features (the catalog, ordering, bookings, the blog and [others](FEATURES.md)) are modules inside it. Each module is an entry point (`tueely/catalog`), not a package of its own.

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

The package is one version, but its folders are layered, and `scripts/check-boundaries.mjs` enforces the layers on every `pnpm check`, along with [whose tables are whose](#how-modules-work-together):

| Folder | May import | Why |
| --- | --- | --- |
| `core` | nothing | Pure data and functions. Runs anywhere, tests in milliseconds. |
| `server` | core, react-router | Runs in the Worker. Never reaches the browser bundle. |
| `ui` | core, react, react-router | Runs in the browser and the Worker. No database code. |
| `presets` | core | Only words, paths and defaults. |
| `admin` | core, server, ui, react, react-router | The admin's frame, sign-in, and the pages every site gets: home, look, business details, features, team, hours, settings, email, activity. Modules add their pages to it. |
| `modules/<name>` | core, server, ui, admin, and the modules it declares in `requires` / `enhances` | One feature end to end: definition, queries, pages, migrations. |
| `site` | core, server, ui, admin, and the modules `channels`, `newsletter`, `ordering` and `website` | The frame around every page: header, footer, cart, player, look, and what shows when there's nothing at an address. Those four modules put something in it. |
| `features` | core, and the index of every module | The list someone chooses from, and the modules made from their choice. |
| `samples` | core | Example content for a new site, as SQL. |
| `routes`, `vite`, `cli`, `node` | core, node built-ins, vite; `cli` also samples, features and presets | Build time and your machine only. |
| `testing` | core, server, node built-ins, react, react-router | Helpers for the package's own tests: a SQLite database with every migration, a request context, a page rendered as the Worker would. Not published. |

Other folders import a folder only through its entry files, which are also the package's entry points: `index.ts` for most folders, a module's `index.ts`, `server.ts` and `ui.ts` (`tueely/catalog`, `tueely/catalog/server`, `tueely/catalog/ui`), and the admin's `index.tsx` and `server.ts`. That way, if a part ever has to become its own package ([when that is](#when-a-part-becomes-its-own-package)), splitting it out is a move, not a rewrite.

## A module

A module is a folder in `src/modules/<name>/` plus `migrations/<name>/`, published as the entry point `tueely/<name>`. Its `defineModule({...})` declares:

- **title**, **about** and **icon**: what the owner sees on the Features page, where they can switch it off
- **settings** with defaults, stored in `core_settings`. One with a `label` and an `input` (a switch, a number, an amount of money, a percentage, text or a choice) appears on the admin's settings page, and is checked before it's saved.
- **names**: what its things are called, one and many: `"catalog.item": ["item", "items"]`. Its texts then say `[a catalog.item]` or `[catalog.items]` in place of the word: "Add [a catalog.item]" is "Add a dish" in a restaurant and "Add an item" anywhere else. A site [changes the name once](FEATURES.md#what-things-are-called), and every text follows.
- **vocabulary**: every word it shows, under its own keys, which presets and clients can override
- **permissions**: what it lets staff do, and which roles may by default (`"ordering.refunds": { label, roles: ["manager"] }`). The owner can change that on the team page.
- **routes**: pages with a stable id (`catalog.index`) and a default path, which presets and clients can move. A route's `area` says who it's for: the public site, the admin (inside its frame), a full-screen staff page such as the till, or an API. Admin and staff pages, APIs, and site pages marked `private` such as a customer's order, are kept out of caches and search engines. An API that serves something public, such as photos or a feed, says `private: false`. A page that's often empty, such as what's live this week, says `listed: false`, and its module puts it in the sitemap while there's something on it.
- **nav** links for the site, in the menu at the top or only in the footer, and an **action**: what a visitor comes to do with it, such as "Order online". The first actions become the buttons in the header and on the home page. An action with `standIn` is only used when no module has a better one: "See the menu" on a site that takes no orders. One with `isReady` waits until its page has something to say, so a new site has no button to an empty one. **menuLinks** are links that depend on what's in the database: the owner's own pages, or a page while there's something on it.
- **adminNav** links for the admin: each with the permission it needs, the group it sits in, an icon, and a count such as new orders. **adminTabs** are pages of the admin that are reached from one of those. Both can have `also`: other words people look for them by ("staff, access, roles"), which is how [Find a page](ADMIN.md#finding-the-way-around) finds something whatever a site calls it.
- **editors**: where each of its public pages is changed in the admin, for staff who look at the page on the site and for the admin's list of pages. `editorId("press_articles", "article")` finds the one a page's address is about. A `title` names a page that's always there, such as the week's program, so that it can be found by it.
- **dashboard**: figures, a chart or a list for the admin's home page, and **setup**: what to do first with this feature, for the checklist there
- **sitemapPaths** for pages that come from the database, with their titles, and **onVisit**, for a module that counts visits
- **mails**: the emails it can send to the business or to a visitor, for the admin's Email page ([how](EMAIL.md#in-a-module-of-a-sites-own))
- **content** and **stays**: which of its tables hold what the business wrote, and which hold what people sent or did ([below](#what-can-be-copied))
- **migrations**, and `requires` / `enhances` on other modules

Everything a module puts on a shared page (a link, a button, a figure, a part of the home page) is asked for from the modules that are on. So a site with three features and one with eighteen both come out as a finished site, and nothing has to be edited when one is switched off.

Names are generic (catalog, not menu). The restaurant preset turns the catalog into "Menu" at `/menu`, the retail preset into "Products" at `/products`, and the appointments preset into "Shop", behind the services people book. In a school's, services are "Programs". The modules underneath stay general.

### Where module lines go

Draw them around data, not around screens or the people who use them. A customer's cart, the kitchen's order board and the owner's list of orders are three screens of one module, `ordering`, because all three read and change the same orders. As three modules, every change to how an order moves through its statuses would have to touch all three.

Before starting a module, check it against these questions:

| Question | If the answer is no |
| --- | --- |
| **Data:** does it own tables no other module writes to? | It's a page or a setting of the module that owns that data. |
| **Off switch:** would some sites that run the module it builds on leave it off? | It's part of that module. Every site that takes orders needs to see them, so the order board is part of `ordering`. |
| **Name:** is there a word for it that no single kind of business owns? | It's probably one business's need. A restaurant's "Kitchen" is a shop's "Packing": both are the order board, named by the preset. |
| **Reach:** would owners in several trades look for it in a list of features, whatever each of them calls it? | Build it in the client that needs it: its own pages, or a module of its own (`package: "."`). |

The first three are held by `pnpm check` for every module in the package. A module has tables of its own that start with its name, and only its own code and migrations name them. With any one module switched off, every other page still opens, and none links to one that's gone. And until a preset renames it, its name and its pages' addresses are plain ones. The last question is for whoever reviews the module.

That one used to be a count: at least three clients had to have needed it. That was right while Tueely built each site by hand. The package is now what a business chooses its features from, so what nearly every small business looks for (a blog, events, reviews, a stamp card) is in it before three clients have asked, as long as it works the same for all of them and can be left off. What one business does its own way still starts in that client. When a third client needs it, build the module from the real versions: what they share becomes the module, and what differs becomes settings, wording or slots.

A request from one client is often a general feature in that client's words. A charity asks for a way to send people its donation flyers. Said without the charity, that's a picture someone can pass on or print, and a shop with a gift card or a club with a poster wants the same. So it's a module with a plain name (`sharing`), it knows nothing about donations, and it can go on any page as a [section](WEBSITE.md#sections), the page about donating included. That page is another module (`giving`), which works without it. The same goes for a form to register, a lesson to listen to or a book sent by post. Before building something in a client, say it without the client's trade, and see whether it still makes sense.

As modules grow, watch for:

- **Too broad:** a setting that changes the flow rather than a value (a `requireTableNumber` switch is fine; a `mode` that runs different code for restaurants and salons is two modules), a setting, column or branch only one client uses, or a fix for one client breaking another.
- **Too narrow:** a module with no tables of its own, or one only a single client has enabled after a few months.

Planned: a report of which sites enable which modules and change which settings. A module only one client enables goes back into that client. A default every client overrides is the wrong default.

### How modules work together

A site runs as one Worker with one D1 database. Every enabled module's pages, loaders and queries are bundled into that Worker, so modules call each other's functions directly and nothing goes over the network.

- **Data:** a module's tables start with its name (`ordering_`), and only that module uses them. Other modules and client pages use its server functions (`tueely/<name>/server`), not its tables. `pnpm check` refuses a query or a migration in the package that names another module's table. Any module may read core's (`core_settings`), and only core's own code writes to them.
- **Code:** a module may import another only if it lists it in `requires` (can't work without it) or `enhances` (adds extras when it's there, checked with `site.has()`). `pnpm check` refuses anything else.
- **Events (planned):** hooks let a module react to another without that module knowing about it. For example, `ordering` announces that an order was placed, and a receipt printer add-on listens.
- **Parts of a page:** what a module has to show on somebody else's page is a [section](WEBSITE.md#sections), which the owner adds and moves. That's how two modules meet on one page without either knowing about the other.
- **Extras:** `catalog` enhances `ordering`, so with ordering on, the catalog's pages get Add buttons and a cart. `ordering` enhances `bookings`, so with both on, the order board lists today's bookings. `website` enhances nearly all of them: it has a section for each, shown when the feature is on and has something to show.
- **Switching one off:** an owner does it on the Features page, without a deploy. The site is then worked out again without that module and anything that requires it (`site.without([...])`): its pages answer "not found", and its links, buttons, settings and permissions are gone. Where someone wrote a link to one of its pages, in a post, an answer or on a photo, the words or the photo stay and the link goes (`site.isOff(href)`). Its tables stay as they are, so switching it back on brings everything back.
- **Live screens:** the order board checks for new orders every 15 seconds, which is enough for a small business. If that isn't fast enough, a Durable Object can push updates over WebSockets.

### Changing a module clients already run

Every module ships in the same version, so a client can't take a new catalog page without also getting the ordering changes released before it. That only works if upgrading is safe, which gives one rule:

**A change to existing behaviour that a client might not want ships switched off.** After upgrading, a site works as it did before until someone turns the change on.

| The change | How it ships |
| --- | --- |
| New behaviour the owner should control | A setting whose default keeps the old behaviour |
| New behaviour a developer should control | An option in the config, such as `catalog({ stock: true })`, off by default |
| A new look for one client | That client's own tokens or pages. No package release. |
| A better design of the package's own pages | On for everyone, and the first thing the changeset says: two designs of every page can't both be kept up. Token names, component props and exports stay, so a site's own colours and pages keep working. |
| A bug or security fix | On for everyone. A wrong total isn't a preference. |

- **Turning it on:** set it in the admin, or for one client under `settings` in `tueely.config.ts`. What a new site should start with goes in what `tueely new` writes ([`src/cli/new-client.ts`](../packages/tueely/src/cli/new-client.ts)), not in a preset or a default.
- **The last release is the test.** `src/features/upgrade.test.ts` makes the same site with this code and with the last version on npm, and compares them: addresses, links, settings, what each role may do, what customers read, exports, component props and tokens. Anything that differs has to be in the lists at its top, with why it leaves a site as it was.
- **A word that gets another name** goes in `RENAMED_WORDS` in `core/vocabulary.ts`, so what a site or a preset wrote under the old one still shows.
- **Changing a default later** changes every site that never set it, so treat it as a breaking change. In the upgrade pull request, clients that want the old behaviour set it in their config.
- **Switches don't stay forever.** Each one is a second version of the code to test. Once no client uses the old behaviour, remove the switch in a breaking release.

The rule covers behaviour, not code: every client still gets the new code. This assumes all clients move to the latest version eventually. If clients start regularly refusing updates, that's a reason to look at [separate packages](#when-a-part-becomes-its-own-package) again.

In an emergency, a fix can be released for an older version (0.4.1 after 0.5 is out). The release workflow doesn't support that today, because it only publishes from `main`. It would also need its own dist-tag so `latest` doesn't move back, and it can't contain migrations.

### The admin is not a module

The admin is part of the package: sign-in, staff roles and permissions, its frame, and the pages every site gets: a home page with each feature's figures, the look, the business's details, which features are on, the team, opening hours, a settings page built from every module's `settings`, the emails the site sends, and the activity log. Each module adds its own admin pages and links, and its `permissions` decide who sees them. A separate dashboard module would have to import every other module and change whenever any of them did. [ADMIN.md](ADMIN.md) covers turning it on, signing in with Google, and the roles.

### What can be copied

The [test site and the real one](DEV-AND-PROD.md) have a database each, and the owner copies between them. Only the module knows which of its tables that's for, so it says so:

```ts
content: [
  { table: "press_topics", title: "press.topics", name: ["name"], unique: ["slug"] },
  {
    table: "press_articles",
    title: "press.title", // the heading of its list on the Test site page
    name: ["title"], // what one is called there, and in Find a page
    needs: { topic_id: "press_topics" }, // comes along when it isn't there yet
    unique: ["slug"], // an address that's in use can't be taken over
    edit: { route: "press.adminArticle", permission: "press.edit" },
  },
],
stays: ["press_messages"],
```

- **`content`** is what the business wrote. The rest of what a table can say (parts of something else, columns that each site keeps its own of, columns with somebody's details) is in [`src/core/content.ts`](../packages/tueely/src/core/content.ts).
- **`stays`** is what people sent or did: orders, sign-ups, votes. It never leaves the site it's on.
- `pnpm check` refuses a module with a table that's in neither, so that nobody's details travel because somebody forgot. When in doubt, it stays.
- Photos and files that are named in a row go along with it.

[`src/server/copy.ts`](../packages/tueely/src/server/copy.ts) does the copying, for every module in one go: files first, then all the rows in one transaction.

## A request

1. The Worker is `createTueelyHandler({ config, build })`. At startup it resolves the config once: module order, final paths, final wording, setting defaults. `SITE_ENV` says whether it's the test site (`dev`) or the real one (`prod`). One that doesn't say is taken for the real one.
2. Per request, it answers a redirect from the config's `redirects` first, and sends `www.` on to the site's own address. Then it reads which features the owner switched off and the business's details, and works with the site as that leaves it.
3. It answers what needs no page: `/robots.txt`, `/sitemap.xml`, and, with the admin on, `/manifest.webmanifest`.
4. Otherwise it puts `{ site, db, settings, env, waitUntil, mode, origin }` on React Router's request context and hands over to React Router. Private pages (admin, staff, most APIs, a customer's order) come back marked `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
5. Any loader, the package's or the client's own, calls `getTueely(context)` to get the database, settings and wording. Client pages call the same module query functions as package pages (`listFeaturedItems`), so a page of a site's own doesn't need its own SQL.
6. Pages render with theme-token classes only (`bg-primary`, `text-muted-foreground`), so the client's `theme.css`, and the look the owner chose, restyle package pages and client pages alike.
7. Once a public page has been sent, modules that asked are told about it (`onVisit`). That's how `insights` counts visits without slowing one down.

## Site details: hours, contact and search engines

A business's details are part of its config, under `site`: `description`, `url`, `image` (the picture in link previews), `contact` (address, phone, email), `links` (where else it's online) and `hours`. Everything that shows them reads them from there, so a site writes them once. With the admin on, that's where they start: the owner changes the name, tagline, description, contact details and links on the Business details page, and what they save wins. In a loader, `site.site` has them as they are now.

| What a visitor or search engine sees | Drawn by | Data from |
| --- | --- | --- |
| "Open now, until 10:00 p.m." | `<OpenStatus>` from `tueely/ui` | `getSiteData(context, request).hours.status` in the root loader |
| The week's hours, today in bold | `<HoursTable>` | `getSiteData(...).hours` |
| Address with a directions link, phone, email | `<ContactDetails>` | `getSiteData(...).contact` |
| The business in search results | `<JsonLd>` in the root layout | `getSiteData(...).structuredData` |
| A page's title, description and link preview | the page's `meta` export | `getPageMeta(context, request, { title })` in its loader |
| A notice at the top of every page ("Closed for repairs on Friday") | `<Announcement>` | `getSiteData(...).announcement`, set on the admin's settings page |
| `/robots.txt` and `/sitemap.xml` | `createTueelyHandler` | the config's pages, and pages modules list from the database, such as each product's; the config's `sitemap` function adds a site's own |
| Whether search engines may show the site | `createTueelyHandler`, in a header of every page | the setting `core.showInSearch`: yes, unless the config or the owner says no |
| Old addresses sent on to new ones | `createTueelyHandler` | the config's `redirects` |
| The picture in the browser's tab | the package's root layout | the logo the owner uploaded, else the config's `icon`, else its `logo` |
| The app on a home screen, for staff at the till | `createTueelyHandler`, with the admin on | the site's name, `themeColor` and `icon` or `logo`; shortcuts to the staff's pages |

The package's own frame (`tueely/site`) draws all of these. A site with its own `app/root.tsx` draws the ones it wants, from the same data.

- **Hours** are text in the site's `timezone`: `"11:30-14:30, 17:00-22:00"`, `"17:00-01:00"` for past midnight, `"closed"`. `resolveSite` checks them, and `tueelyRoutes(config)` calls it during the build, so a typo stops the build with a message saying what's wrong instead of showing wrong hours.
- **Open or closed** is worked out in the loader when the page is served, not in the browser, so the HTML from the Worker and the page after hydration always agree.
- **Words** such as "Open now" and "Get directions" are `core.*` keys, changed under `vocabulary` like any module's.
- **The logic is plain functions in core** (`parseOpeningHours`, `openStateAt`, `describeHours`, `describeContact`, `pageMetaTags`, `businessStructuredData`). Components only draw what those return, so a site that wants a different look writes its own component from the same data.
- **Catalog pages** add their own structured data: a `Menu` for food businesses, an `OfferCatalog` for others, with prices and sold-out items.
- **The owner's hours:** with the admin on, the owner changes the week's hours and adds special days (closed for repairs, a short day) on its hours page. The config's hours are where they start.
- **Redirects** (`redirects: { "/menu.html": "/menu" }`) send an old site's addresses on with a 301, keeping the query string. `resolveSite` refuses one that would hide one of the site's own pages.
- **`themeColor`** colours a phone's browser bar, and the app's once it's on a home screen. Without a logo, the browser's tab shows the name's first letter on it. A look the owner picks in the admin takes over both.

## Customising a client: the rungs

Most sites need the first three. [WEBSITE.md](WEBSITE.md) covers them, with every token.

| Rung | Where | Survives package upgrades |
| --- | --- | --- |
| 1. Content, settings, the look and which features are on | Admin (D1) | Always |
| 2. Config: features, preset, wording, paths, nav | `tueely.config.ts` | Unless a key is renamed (a breaking change, listed in the changelog) |
| 3. A ready-made look and the site's own colours, corners and typefaces | `theme.css` | Unless a token is renamed |
| 4. A module of its own, for settings and words the owner changes | `package: "."` in `tueely.config.ts` ([example](ADMIN.md#text-on-the-sites-own-pages)) | Yes |
| 5. Own pages | `app/routes/`, in [an app folder of its own](OWN-APP.md) | Yes, but they use package queries and components, which can change on a minor. The folder's own files are the site's to keep up to date. |
| 6. Own frame, around the package's pages | `app/root.tsx` there, with the data from `getFrameData` | Same as 5 |
| 7. Slots, hooks, page overrides | Not built yet | Designed to, once they exist |

**No forking the package for one client.** If a client needs something these rungs can't give, it becomes a package feature, a setting or a slot that every client gets.

### A completely different design

There's no separate starter template for a site that wants its own design. It would mean copying the package's pages into the client to edit, which forks them, and package fixes would stop reaching that client. Most redesigns fit in rung 3, and the rest in 5 and 6. For the rest, a page override (rung 7) points a route id, such as `catalog.index`, at the client's own file. That file gets its data from the same module server functions the package's page uses and supplies its own markup. Cart and checkout logic then keeps upgrading with the package, whatever the pages look like.

This only works if package pages keep data code separate from markup. Every package page gets its data and makes its changes through functions on its module's `/server` entry, as the catalog page does with `listCatalog`. Page overrides get built when the first client needs one.

## Migrations

Modules ship numbered SQL (`migrations/catalog/0001_init.sql`). `tueely dev`, run in a client, copies the SQL of every module in its config into the client's `migrations/` folder as `0002_catalog__0001_init.sql`, with a header naming its source. Wrangler then applies and records them like any D1 migration. Shipped migrations never change: the command refuses one that was edited, renamed or deleted, and a change always goes in the next number.

`tueely deploy` migrates a database before the new code goes up, so every migration must also work with the previous release's code. [MIGRATIONS.md](MIGRATIONS.md) covers upgrading a client, changing or removing columns safely, and what happens when a client skips versions, goes back a version or switches a module on or off.

## Development and release

- **Locally**, a site can link to a checkout of this repo instead of npm, so package and site changes can be made together ([RELEASING.md](RELEASING.md#4-trying-a-change-in-a-site-before-its-released)). `pnpm build` in the package, then refresh.
- **Online**, each client pins an exact package version, which goes on its test site first and then on its real one. A release is staged by CI and approved by a person with 2FA (see [RELEASING.md](RELEASING.md)). Sites upgrade one at a time, a few early ones first.

## Where it goes next

The default site, the admin, and [every feature a business can switch on](FEATURES.md) are in the package. Next, roughly in order, each shown on the demo site ([demo.tuee.ly](https://demo.tuee.ly)) first:

1. **CI on a real site.** CI builds the demo site against every package PR, so a change that breaks sites fails before release.
2. **Choosing features without a developer.** A page where a business picks its features and gets a site set up with them, from the list the package keeps (`tueely/features`).
3. **Reaching people:** a text message when an order is ready, and new posts to the newsletter's subscribers. [Emails](EMAIL.md) for what comes in are there.
4. **Then, as sites need them:** delivery zones drawn on a map, couriers' own prices and labels, class passes and gift cards, slots, hooks and page overrides for client-specific pieces, more presets.
5. **Much later:** a help button that can also answer in its own words, only from what's on the site, and hands over to a person when it can't.

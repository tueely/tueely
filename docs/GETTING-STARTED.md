# Getting started

This guide takes a new site from an empty folder to live on Cloudflare: the files it needs, its D1 database and tables, the admin's secrets, and the first deploy. Each step is a file to create or a command to run.

A site is a small React Router app that runs as a Cloudflare Worker, with one D1 database for its content. The `tueely` package supplies the rest: every page, the design, the header and footer, and the admin. The site's own folder says which business it is, which features it has and which colours it wears. There are no pages to write.

## What you need

- Node 22.22 or newer (24 recommended), and pnpm 12: `npm install -g pnpm@12`. The commands below use pnpm.
- A Cloudflare account. The free plan covers a Worker and a D1 database.

## 1. Create the files

```text
my-site/
├── tueely.config.ts          the business, and the features its site has
├── theme.css                 how it looks: a ready-made look, and your changes to it
├── public/                   the logo, and the picture for link previews
│
│   The rest is the same for every site
├── app/
│   ├── root.tsx              the frame around every page
│   ├── routes.ts             every page of the features above
│   └── entry.server.tsx      sends each page
├── workers/
│   └── app.ts                the Worker
├── migrations/               SQL copied from the package by `tueely migrations`
├── wrangler.jsonc            the Worker's name, its database and its address
├── package.json
├── pnpm-workspace.yaml       pnpm settings
├── .gitignore
├── vite.config.ts            the build
├── react-router.config.ts
├── tsconfig.json             TypeScript, with the two below
├── tsconfig.cloudflare.json
└── tsconfig.node.json
```

Make a folder for the site, then create each file below in it.

### The two files you'll change

**`tueely.config.ts`**

```ts
// What the site is, and which parts of the package it runs.
import { defineConfig } from "tueely";
import { blog } from "tueely/blog";
import { bookings } from "tueely/bookings";
import { catalog } from "tueely/catalog";
import { enquiries } from "tueely/enquiries";
import { events } from "tueely/events";
import { gallery } from "tueely/gallery";
import { ordering } from "tueely/ordering";
import { restaurant } from "tueely/presets";
import { website } from "tueely/website";

export default defineConfig({
  site: {
    name: "Example Café",
    url: "https://www.example.com",
    description: "Coffee, lunch and cakes by the park.",
    // logo: "/logo.svg", // in public/
    themeColor: "#f4a52a", // the browser's bar on phones, and its tab until there's a logo: the brand colour
    locale: "en-CA",
    currency: "CAD",
    timezone: "America/Toronto",
    contact: {
      phone: "+1 416 555 0123",
      email: "hello@example.com",
      address: { street: "12 Example Street", city: "Toronto", region: "ON", postalCode: "M5V 2T6", country: "CA" },
    },
    // In the timezone above. A day left out is closed.
    hours: { tue: "08:00-16:00", wed: "08:00-16:00", thu: "08:00-16:00", fri: "08:00-21:00", sat: "09:00-21:00", sun: "09:00-15:00" },
  },

  // The words and addresses for a kind of business: the catalog is the Menu, at /menu.
  // retail() makes it Products, at /products. appointments() puts services and booking first,
  // and school() puts classes and camps first, with a form to register.
  preset: restaurant(),

  // Keep the features this business needs. Each adds its own pages, admin pages and tables.
  // website() is the home page and any page the owner writes. There are more: docs/FEATURES.md.
  modules: [catalog(), ordering(), bookings(), events(), blog(), gallery(), enquiries(), website()],

  // The admin at /admin, for the owner and staff: a shared access code, and PINs for a till.
  admin: { signIn: ["code", "pin"] },

  // Settings to begin with, until the owner changes them in the admin. These two make the menu
  // a list with a bar of its sections. Without them it's cards with big photos.
  settings: { "catalog.layout": "list", "catalog.sectionNav": true },
});
```

**`theme.css`**

```css
/* Tailwind, the package's styles, then a look. */
@import "tailwindcss";
@import "tueely/theme.css";
/* Or: harbour, orchard, brick, plum, rose, coal. */
@import "tueely/themes/marigold.css";

/* Your changes to it. Every name is in docs/WEBSITE.md. */
@theme {
  /* --color-primary: #1d3f9a; */
  /* --color-primary-foreground: #ffffff; */
}
```

[The website and its look](WEBSITE.md) covers colours, corners and typefaces. The owner can also pick a look and upload a logo in the admin, without a deploy.

### The files that stay as they are

**`app/root.tsx`**

```tsx
// The frame around every page: the header, the footer and the cart, from the package.
import "../theme.css";

export { default, ErrorBoundary, Layout, meta } from "tueely/site";
export { loader } from "tueely/site/server";
```

**`app/routes.ts`**

```ts
// Every page of the features in tueely.config.ts. A page of your own goes before them.
import type { RouteConfig } from "@react-router/dev/routes";
import { tueelyRoutes } from "tueely/routes";
import config from "../tueely.config";

export default tueelyRoutes(config) satisfies RouteConfig;
```

**`app/entry.server.tsx`**

```tsx
// Sends each page from the Worker.
export { default } from "tueely/site/entry-server";
```

**`workers/app.ts`**

```ts
// The Worker. It reads tueely.config.ts, connects the D1 database and serves
// every page, /robots.txt, /sitemap.xml and the redirects.
import { createTueelyHandler } from "tueely/server";
import config from "../tueely.config";

export default createTueelyHandler({
  config,
  build: () => import("virtual:react-router/server-build"),
  mode: import.meta.env.MODE,
}) satisfies ExportedHandler<Env>;
```

**`wrangler.jsonc`**

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "my-site",
  "main": "./workers/app.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "d1_databases": [
    {
      // The package looks for the binding "DB".
      "binding": "DB",
      "database_name": "my-site",
      // From `wrangler d1 create` in step 2. Until then, this placeholder works on your computer.
      "database_id": "00000000-0000-0000-0000-000000000000",
      "migrations_dir": "migrations"
    }
  ]
}
```

**`package.json`**

```json
{
  "name": "my-site",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "react-router dev",
    "build": "react-router build",
    "deploy": "pnpm build && wrangler deploy",
    "typegen": "wrangler types && react-router typegen",
    "typecheck": "pnpm typegen && tsc -b",
    "migrations": "tueely migrations",
    "db:migrate": "wrangler d1 migrations apply DB --local",
    "db:migrate:remote": "wrangler d1 migrations apply DB --remote",
    "db:sample": "tueely sample --out .wrangler/sample.sql && wrangler d1 execute DB --local --file .wrangler/sample.sql"
  }
}
```

**`pnpm-workspace.yaml`**

```yaml
# esbuild (the bundler Vite uses) and workerd (Cloudflare's local runtime)
# download a native binary when they're installed. pnpm only runs the
# install scripts listed here.
allowBuilds:
  esbuild: true
  workerd: true
```

**`.gitignore`**

```text
node_modules/
build/
.react-router/
.wrangler/
.dev.vars
worker-configuration.d.ts
*.tsbuildinfo
```

**`vite.config.ts`**

```ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { tueely } from "tueely/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    // Lets the package's pages build as part of the site.
    tueely(),
    reactRouter(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
```

**`react-router.config.ts`**

```ts
import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
} satisfies Config;
```

**`tsconfig.json`**

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.cloudflare.json" }],
  "compilerOptions": {
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true
  }
}
```

**`tsconfig.cloudflare.json`**

```json
{
  "extends": "./tsconfig.json",
  "include": [".react-router/types/**/*", "app/**/*", "workers/**/*", "tueely.config.ts", "worker-configuration.d.ts"],
  "compilerOptions": {
    "composite": true,
    "lib": ["DOM", "DOM.Iterable", "ES2023"],
    "types": ["vite/client"],
    "target": "ES2023",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "rootDirs": [".", "./.react-router/types"],
    "paths": { "~/*": ["./app/*"] },
    "resolveJsonModule": true
  }
}
```

**`tsconfig.node.json`**

```json
{
  "extends": "./tsconfig.json",
  "include": ["vite.config.ts", "react-router.config.ts"],
  "compilerOptions": {
    "composite": true,
    "types": ["node"],
    "lib": ["ES2023"],
    "target": "ES2023",
    "module": "ES2022",
    "moduleResolution": "bundler"
  }
}
```

Then install the package, and the tools a site builds with:

```bash
pnpm add tueely react react-dom react-router@8
pnpm add -D @react-router/dev@8 @cloudflare/vite-plugin@1 vite@8 wrangler@4 tailwindcss@4 @tailwindcss/vite@4 typescript @types/react @types/react-dom @types/node@24
```

Keep `@cloudflare/vite-plugin` on version 1: version 2 no longer reads `wrangler.jsonc`.

pnpm holds back versions published very recently, in case they turn out to be malicious. To install a `tueely` release on the day it comes out, add `minimumReleaseAgeExclude: [tueely]` to `pnpm-workspace.yaml`.

## 2. Set up the database

Each site has its own D1 database. Sign in to Cloudflare and create it:

```bash
pnpm wrangler login
pnpm wrangler d1 create my-site
```

Wrangler prints the new database's id. Put it in `database_id` in `wrangler.jsonc`. If Wrangler offers to add the database to `wrangler.jsonc` itself, keep the binding name `DB`.

Then copy the tables the site needs from the package, and create them in a database on your computer:

```bash
pnpm migrations   # copies core's SQL and each feature's into migrations/
pnpm db:migrate   # applies it to the local database, kept in .wrangler/
```

With the config above, `pnpm migrations` copies:

```text
  + migrations/0001_core__0001_init.sql
  + migrations/0002_core__0002_staff.sql
  + migrations/0003_core__0003_levels.sql
  + migrations/0004_core__0004_mail.sql
  + migrations/0005_core__0005_editing.sql
  + migrations/0006_core__0006_files.sql
  + migrations/0007_catalog__0001_init.sql
  + migrations/0008_catalog__0002_tags.sql
  + migrations/0009_catalog__0003_selling.sql
  + migrations/0010_catalog__0004_sellers.sql
  + migrations/0011_ordering__0001_init.sql
  + migrations/0012_ordering__0002_shipping.sql
  + migrations/0013_bookings__0001_init.sql
  + migrations/0014_bookings__0002_service.sql
  + migrations/0015_events__0001_init.sql
  + migrations/0016_blog__0001_init.sql
  + migrations/0017_blog__0002_more_topics.sql
  + migrations/0018_gallery__0001_init.sql
  + migrations/0019_enquiries__0001_init.sql
  + migrations/0020_website__0001_init.sql
  + migrations/0021_website__0002_sections.sql
```

Commit `migrations/` with the site, and never edit the copied files: an upgrade checks them, and copies nothing if one has changed. SQL of your own goes in the same folder, numbered after the last file, without a double underscore: `0022_move_old_menu.sql`.

[FEATURES.md](FEATURES.md#each-feature) lists each feature's tables.

### Something to look at

A new site is empty: its pages work, and the admin's home page says what to do first. To see it full, load the sample:

```bash
pnpm db:sample
```

It fills every feature the site has with a made-up restaurant's menu, orders, bookings, posts and the rest, dated around today. Any other preset gets the same one. It adds rows and never changes one that's there, but it's for your own computer or a demo: someone would have to clear it all out of a real site. To start over, delete `.wrangler/state` and run `pnpm db:migrate`.

For real content, the owner adds it in the admin. To bring a menu over from an old site, write it as SQL:

**`seed.sql`**

```sql
INSERT INTO catalog_categories (id, name, position) VALUES ('drinks', 'Drinks', 1);
INSERT INTO catalog_items (id, category_id, name, description, price_minor, position)
VALUES ('flat-white', 'drinks', 'Flat white', 'A double espresso with steamed milk.', 450, 1);
```

```bash
pnpm wrangler d1 execute DB --local --file seed.sql   # --remote for the live database
```

Money is in the smallest unit of the site's currency: `450` is $4.50.

## 3. Run it on your computer

```bash
pnpm dev
```

Open <http://localhost:5173>. The admin is at <http://localhost:5173/admin>. On your computer, its sign-in page has a button that signs you in as the owner, so no secrets are needed yet. The button never appears on a live site.

To try the real sign-in on your computer, put the secrets from step 5 in a `.dev.vars` file. Git ignores it.

```text
SESSION_SECRET=any-random-string-of-at-least-32-characters
ADMIN_ACCESS_CODE=at-least-8-characters
OWNER_PIN=2468
```

`pnpm typecheck` checks your files against the package's types.

## 4. Go live

Create the tables in the live database, then deploy:

```bash
pnpm db:migrate:remote
pnpm run deploy
```

The site is now at `https://my-site.<your subdomain>.workers.dev`. For your own domain, its DNS has to be on Cloudflare. Add it to `wrangler.jsonc` and deploy again:

```jsonc
"routes": [{ "pattern": "www.example.com", "custom_domain": true }]
```

Cloudflare creates the DNS record and the certificate on the next deploy.

### Before it's ready

Search engines find a site by themselves, ready or not. To put one online for somebody to look at first, or a copy of a site that's somewhere else, ask them to leave it out:

```ts
settings: { "core.showInSearch": false },
```

Every page then says so to Google and the others. Anyone with the address still gets in, and a link sent in a chat still comes with its picture. The first page of the admin keeps **Let search engines show the site** on its list until the owner switches it on under Settings, or that line is taken out.

## 5. Add the secrets

The admin stays locked until its secrets are set. Set each one with Wrangler, which asks for the value:

```bash
openssl rand -base64 48 | pnpm wrangler secret put SESSION_SECRET
pnpm wrangler secret put ADMIN_ACCESS_CODE
pnpm wrangler secret put OWNER_PIN
```

Each takes effect straight away, without another deploy.

| Secret | Needed for | Value |
| --- | --- | --- |
| `SESSION_SECRET` | The admin, with any way of signing in | A random string of 32 characters or more |
| `ADMIN_ACCESS_CODE` | `signIn: ["code"]` | The shared access code: 8 characters or more |
| `OWNER_PIN` | `signIn: ["pin"]` | The owner's PIN: 4 to 8 digits. Staff get their own on the team page. |
| `ADMIN_EMAILS` | `signIn: ["google"]` | The owners' Google accounts, separated by commas |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `signIn: ["google"]` | A Google OAuth client ([how](ADMIN.md#google)) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments, with `ordering` | From Stripe ([how](ORDERING.md#payment)). Without them, customers pay in person. |
| `GOOGLE_MAPS_API_KEY` | Optional, with `ordering({ delivery: true })` | Looks up delivery addresses with Google instead of OpenStreetMap's Nominatim |
| `GEOCODER_USER_AGENT` | Optional, with delivery through Nominatim | How the site names itself to Nominatim, with a way to reach you: `example-cafe (hello@example.com)` |
| `TELEGRAM_BOT_TOKEN` | Optional, with `channels` | Brings in what's posted in Telegram channels and groups ([how](CHANNELS.md#telegram)) |

Secrets never go in `wrangler.jsonc` or the repository. Changing `SESSION_SECRET` later signs everyone out, and every staff PIN has to be set again: see [the admin guide](ADMIN.md).

### Email

A site can write to its owner when a message, a booking or an order comes in, and answer the person who sent it. That takes one line in `tueely.config.ts`, one in `wrangler.jsonc`, and an address set up with Cloudflare: see [Email from the site](EMAIL.md). Until then everything still arrives in the admin.

## 6. Photos and files: D1 or R2

Photos uploaded in the admin are kept in the D1 database, up to 1.5 MB each. That suits a few dozen photos. For bigger photos, or many, create an R2 bucket and bind it as `MEDIA`. New photos then go there, up to 8 MB each, and the ones already in D1 keep working.

The same goes for other files, such as a flyer's PDF: up to 1 GB with the bucket. What comes in from Telegram or YouTube stays there and needs neither. People can attach up to 10 MB to a form with it, and 1.5 MB without.

```bash
pnpm wrangler r2 bucket create my-site-media
```

```jsonc
// wrangler.jsonc
"r2_buckets": [{ "binding": "MEDIA", "bucket_name": "my-site-media" }]
```

Either way, they're served from the site at `/media/…`. Photos can be JPEG, PNG, WebP or AVIF.

## 7. Upgrade

Read the [changelog](../packages/tueely/CHANGELOG.md) for every version since yours first. Any 0.x minor version may change the API. Then:

```bash
pnpm add tueely@<version>
pnpm migrations          # copies any new SQL
pnpm db:migrate          # then check the site with pnpm dev
pnpm db:migrate:remote   # always before deploying, never after
pnpm run deploy
```

[Migrations and upgrades](MIGRATIONS.md) covers skipped versions, going back a version, and restoring the live database.

## What to change where

| To change | Where |
| --- | --- |
| The menu, prices, photos, posts, events, forms, the home page and other pages, opening hours, the announcement, emails, the team | The admin, at `/admin` |
| The logo, colours and corners, and how pages start | The admin's Look page, or `theme.css` and the config's `site` |
| Which features are on | The admin's Features page, for those the site has. `tueely.config.ts` for others. |
| Typefaces | `theme.css` ([how](WEBSITE.md#typefaces)) |
| The business's details to begin with, words and addresses | `tueely.config.ts` |
| Pages that need code of their own | `app/routes/`, listed in `app/routes.ts` ([example](WEBSITE.md#pages-of-a-sites-own)) |
| The header or the footer itself | `app/root.tsx` ([example](WEBSITE.md#a-frame-of-a-sites-own)) |

Never edit the package's code for one site: a change every site could use belongs in the package.

### Config

| Option | What it does |
| --- | --- |
| `site` | The business: `name`, `tagline`, `description`, `url`, `logo`, `logoStyle` (how the logo goes on the brand colour: `"tile"`, `"white"` or `"plain"`), `logoHasName` (`true` when the name is in it), `pageTops` (`"plain"` for pages that start on white instead of the brand colour), `icon` (a square picture for the browser's tab, when the logo is a wide one), `image` (the picture in link previews, 1200 × 630), `themeColor` (the brand colour, for the browser bar on phones and, without a logo, its tab), `locale`, `currency`, `timezone`, `contact` (a phone number shows the way it's written here, and dials from anywhere), `links` (Instagram and the like), `hours`, `businessType` (for search engines, such as `"Bakery"`) |
| `preset` | `restaurant()`, `retail()`, `appointments()` or `school()`, from `tueely/presets`: the words and addresses for a kind of business |
| `modules` | The features the site has, each with its options. [FEATURES.md](FEATURES.md) lists them. The menu follows their order. |
| `admin` | `true` for the admin with the default ways in (Google and the access code), or `{ signIn: ["google", "code", "pin"], codeRole: "manager" }`. Off by default. |
| `mail` | `{ from: "noreply@example.com" }`: the address the site's email comes from. Without it, no email. [How to set it up](EMAIL.md) |
| `vocabulary` | Any word the package uses: `{ "catalog.title": "Food" }`. The keys are in each module's `vocabulary`. |
| `paths` | Move a page, by route id: `{ "catalog.index": "food" }` |
| `nav` | The links to begin with, until the owner arranges them: `(links) => [...links, { href: "/press", label: "Press", place: "footer" }]` |
| `settings` | Defaults for the owner's settings: `{ "catalog.layout": "list", "catalog.search": true }` |
| `sitemap` | Add your own pages to `/sitemap.xml`: `(paths) => [...paths, "/press"]` |
| `redirects` | Send an old site's addresses on, permanently: `{ "/menu.html": "/menu" }` |

To add a feature later, list it in `tueely.config.ts`, run `pnpm migrations` and `pnpm db:migrate`, then `pnpm db:migrate:remote` and deploy.

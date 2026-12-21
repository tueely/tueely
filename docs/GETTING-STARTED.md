# Getting started

This guide takes a new site from an empty folder to live on Cloudflare: the files it needs, its D1 database and tables, the admin's secrets, and the first deploy. Each step is a file to create or a command to run.

A site is a small React Router app that runs as a Cloudflare Worker, with one D1 database for its content. The `tueely` package supplies the Worker, the modules' pages and the admin. The site keeps its own config, colours and a few pages of its own.

## What you need

- Node 22.22 or newer (24 recommended), and pnpm 12: `npm install -g pnpm@12`. The commands below use pnpm.
- A Cloudflare account. The free plan covers a Worker and a D1 database.

## 1. Create the files

```text
my-site/
├── package.json
├── pnpm-workspace.yaml       pnpm settings
├── .gitignore
├── tueely.config.ts          the business, and the modules it runs
├── wrangler.jsonc            the Worker, its database and its address
├── vite.config.ts            the build
├── react-router.config.ts
├── tsconfig.json             TypeScript, with the two below
├── tsconfig.cloudflare.json
├── tsconfig.node.json
├── workers/
│   └── app.ts                the Worker
├── app/
│   ├── root.tsx              the header and footer around every page
│   ├── routes.ts             every address: your own pages and the modules' pages
│   ├── routes/
│   │   └── home.tsx          the home page
│   ├── entry.server.tsx      streams each page
│   └── app.css               Tailwind, the package's design tokens and your colours
└── migrations/               SQL copied from the package by `tueely migrations`
```

Make a folder for the site, then create each file below in it.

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
    "db:migrate:remote": "wrangler d1 migrations apply DB --remote"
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

Install the package and the tools a site builds with:

```bash
pnpm add tueely react react-dom react-router@8 isbot
pnpm add -D @react-router/dev@8 @cloudflare/vite-plugin@1 vite@8 wrangler@4 tailwindcss@4 @tailwindcss/vite@4 typescript @types/react @types/react-dom @types/node@24
```

Keep `@cloudflare/vite-plugin` on version 1: version 2 no longer reads `wrangler.jsonc`.

pnpm holds back versions published very recently, in case they turn out to be malicious. To install a `tueely` release on the day it comes out, add `minimumReleaseAgeExclude: [tueely]` to `pnpm-workspace.yaml`.

**`tueely.config.ts`**

```ts
// What the site is, and which parts of the package it runs.
import { defineConfig } from "tueely";
import { bookings } from "tueely/bookings";
import { catalog } from "tueely/catalog";
import { enquiries } from "tueely/enquiries";
import { gallery } from "tueely/gallery";
import { ordering } from "tueely/ordering";
import { restaurant } from "tueely/presets";

export default defineConfig({
  site: {
    name: "Example Café",
    url: "https://www.example.com",
    description: "Coffee, lunch and cakes by the park.",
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
  // retail() makes it Products, at /products.
  preset: restaurant(),

  // Keep the modules this business needs. Each adds its own pages, admin pages and tables.
  modules: [catalog(), ordering(), bookings(), enquiries(), gallery()],

  // The admin at /admin, for the owner and staff: a shared access code, and PINs for a till.
  admin: { signIn: ["code", "pin"] },
});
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

**`workers/app.ts`**

```ts
// The Worker. The package does the work: it reads tueely.config.ts, connects the
// D1 database and serves every page, /robots.txt, /sitemap.xml and the redirects.
import { createTueelyHandler } from "tueely/server";
import config from "../tueely.config";

export default createTueelyHandler({
  config,
  build: () => import("virtual:react-router/server-build"),
  mode: import.meta.env.MODE,
}) satisfies ExportedHandler<Env>;
```

**`app/routes.ts`**

```ts
// Every address on the site: your own pages, then the pages of the modules in tueely.config.ts.
import { index, type RouteConfig } from "@react-router/dev/routes";
import { tueelyRoutes } from "tueely/routes";
import config from "../tueely.config";

export default [index("routes/home.tsx"), ...tueelyRoutes(config)] satisfies RouteConfig;
```

**`app/root.tsx`**

```tsx
// The frame around every page. The header and footer show what tueely.config.ts
// says: the name, the links, the opening hours and the contact details.
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { getSiteData } from "tueely/server";
import { Announcement, ContactDetails, HoursTable, JsonLd, OpenStatus, SiteFooter, SiteHeader, useIsStaffPage } from "tueely/ui";
import type { Route } from "./+types/root";
import "./app.css";

export async function loader({ context, request }: Route.LoaderArgs) {
  return getSiteData(context, request);
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-dvh flex-col">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const { site, nav, hours, contact, structuredData, announcement } = loaderData;
  // The admin and staff pages draw their own frame.
  const staffPage = useIsStaffPage();
  if (staffPage) return <Outlet />;

  return (
    <>
      <Announcement text={announcement} />
      <JsonLd data={structuredData} />
      <SiteHeader site={site} nav={nav}>
        {hours ? <OpenStatus status={hours.status} /> : null}
      </SiteHeader>
      <div className="flex-1">
        <Outlet />
      </div>
      <SiteFooter site={site}>
        <div className="grid gap-10 sm:grid-cols-2">
          {hours ? <HoursTable hours={hours} /> : null}
          {contact ? <ContactDetails contact={contact} /> : null}
        </div>
      </SiteFooter>
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto max-w-2xl px-6 py-24">
      <h1 className="font-display text-4xl font-semibold">{notFound ? "Page not found" : "Something went wrong"}</h1>
      <a href="/" className="mt-8 inline-block text-primary underline">
        Go to the home page
      </a>
    </main>
  );
}
```

**`app/routes/home.tsx`**

```tsx
// A page of the site's own. The package never touches it, so it can look like anything.
import { Link } from "react-router";
import { getPageMeta, getTueely } from "tueely/server";
import type { Route } from "./+types/home";

export function loader({ context, request }: Route.LoaderArgs) {
  const { site } = getTueely(context);
  return {
    // The page title, description and link preview. The home page's title is the business name.
    meta: getPageMeta(context, request),
    name: site.site.name,
    catalog: { href: site.href("catalog.index"), label: site.t("catalog.title") },
  };
}

export const meta: Route.MetaFunction = ({ loaderData }) => loaderData?.meta ?? [];

export default function Home({ loaderData }: Route.ComponentProps) {
  const { name, catalog } = loaderData;
  return (
    <main className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="font-display text-5xl font-semibold">{name}</h1>
      <Link to={catalog.href} className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground">
        {catalog.label}
      </Link>
    </main>
  );
}
```

**`app/entry.server.tsx`**

```tsx
// Streams each page from the Worker. Standard React Router code for Cloudflare.
import { isbot } from "isbot";
import { renderToReadableStream } from "react-dom/server";
import type { EntryContext, RouterContextProvider } from "react-router";
import { ServerRouter } from "react-router";

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  _loadContext: RouterContextProvider,
) {
  let shellRendered = false;
  const userAgent = request.headers.get("user-agent");

  const body = await renderToReadableStream(<ServerRouter context={routerContext} url={request.url} />, {
    onError(error: unknown) {
      responseStatusCode = 500;
      if (shellRendered) console.error(error);
    },
  });
  shellRendered = true;

  // Search engines get the whole page at once.
  if ((userAgent && isbot(userAgent)) || routerContext.isSpaMode) {
    await body.allReady;
  }

  responseHeaders.set("Content-Type", "text/html");
  return new Response(body, { headers: responseHeaders, status: responseStatusCode });
}
```

**`app/app.css`**

```css
/* Tailwind, then the package's design tokens, then your own values for them. */
@import "tailwindcss";
@import "tueely/theme.css";

@theme {
  --color-primary: #1d3f9a;
  --color-primary-foreground: #ffffff;
}
```

Every package page is styled with the tokens in [`theme.css`](../packages/tueely/theme.css): colours, fonts and corners. Give any of them a new value in your `@theme` block and every page follows, the package's included. Your own pages use them as Tailwind classes: `bg-primary`, `text-muted-foreground`, `rounded-card`.

## 2. Set up the database

Each site has its own D1 database. Sign in to Cloudflare and create it:

```bash
pnpm wrangler login
pnpm wrangler d1 create my-site
```

Wrangler prints the new database's id. Put it in `database_id` in `wrangler.jsonc`. If Wrangler offers to add the database to `wrangler.jsonc` itself, keep the binding name `DB`.

Then copy the tables the site needs from the package, and create them in a database on your computer:

```bash
pnpm migrations   # copies core's SQL and each enabled module's into migrations/
pnpm db:migrate   # applies it to the local database, kept in .wrangler/
```

With the config above, `pnpm migrations` copies:

```text
  + migrations/0001_core__0001_init.sql
  + migrations/0002_core__0002_staff.sql
  + migrations/0003_catalog__0001_init.sql
  + migrations/0004_catalog__0002_tags.sql
  + migrations/0005_catalog__0003_selling.sql
  + migrations/0006_ordering__0001_init.sql
  + migrations/0007_bookings__0001_init.sql
  + migrations/0008_enquiries__0001_init.sql
  + migrations/0009_gallery__0001_init.sql
```

Commit `migrations/` with the site, and never edit the copied files: an upgrade checks them, and copies nothing if one has changed. SQL of your own goes in the same folder, numbered after the last file, without a double underscore: `0010_move_old_menu.sql`.

### What each table holds

| Module | Tables | What they hold |
| --- | --- | --- |
| Every site | `core_settings` | The owner's settings, as changed in the admin. A setting that isn't here uses its default. |
| Every site, used with `admin` | `core_staff`, `core_sessions`, `core_trusted_devices`, `core_rate_events` | The team, who is signed in, devices trusted to sign in with a PIN, and recent wrong codes and PINs |
| | `core_activity`, `core_media` | The activity log, and photos uploaded in the admin (unless they go to R2, see step 6) |
| `catalog` | `catalog_categories`, `catalog_items` | What the business sells, in sections: names, prices, photos, tags, sold out |
| | `catalog_option_groups`, `catalog_options` | Choices on an item, such as a size or extras, and their prices |
| | `catalog_stock_movements` | With `catalog({ stock: true })`: stock received, sold, damaged and counted |
| `ordering` | `ordering_orders`, `ordering_order_lines`, `ordering_events` | Orders, what's in them, and each change of status with who made it |
| | `ordering_payments` | Payments and refunds: by card, in person and at the till |
| | `ordering_guest_orders` | Which orders were placed from which browser, so customers see theirs without an account |
| | `ordering_stripe_events` | Stripe's messages already handled, so none counts twice |
| | `ordering_geocode_cache` | With `ordering({ delivery: true })`: addresses already looked up, kept 60 days |
| `bookings` | `bookings_requests` | Table or appointment requests, and whether they're confirmed |
| `enquiries` | `enquiries_messages` | Messages and quote requests from the site's forms |
| `gallery` | `gallery_photos` | The gallery's photos, captions and order |

Money is stored in the smallest unit of the site's currency: `1295` is $12.95.

### Content

The owner adds the menu, photos and everything else in the admin. To start with sample content instead, or to bring a menu over from an old site, write it as SQL:

**`seed.sql`**

```sql
INSERT INTO catalog_categories (id, name, position) VALUES ('drinks', 'Drinks', 1);
INSERT INTO catalog_items (id, category_id, name, description, price_minor, position)
VALUES ('flat-white', 'drinks', 'Flat white', 'A double espresso with steamed milk.', 450, 1);
```

```bash
pnpm wrangler d1 execute DB --local --file seed.sql   # --remote for the live database
```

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

Secrets never go in `wrangler.jsonc` or the repository. Changing `SESSION_SECRET` later signs everyone out, and every staff PIN has to be set again: see [the admin guide](ADMIN.md).

## 6. Photos: D1 or R2

Photos uploaded in the admin are kept in the D1 database, up to 1.5 MB each. That suits a few dozen photos. For bigger photos, or many, create an R2 bucket and bind it as `MEDIA`. New photos then go there, up to 8 MB each, and the ones already in D1 keep working.

```bash
pnpm wrangler r2 bucket create my-site-media
```

```jsonc
// wrangler.jsonc
"r2_buckets": [{ "binding": "MEDIA", "bucket_name": "my-site-media" }]
```

Either way, photos are served from the site at `/media/…`. Only JPEG, PNG, WebP and AVIF files are accepted.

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
| The menu, prices, photos, opening hours for a holiday, the announcement, the team | The admin, at `/admin` |
| The business's details, modules, words and addresses | `tueely.config.ts` |
| Colours, fonts and corners on every page | Your `@theme` block in `app/app.css` |
| Pages of your own | `app/routes/`, listed in `app/routes.ts` |
| The header and footer | `app/root.tsx` |

Never edit the package's code for one site: a change every site could use belongs in the package.

### Config

| Option | What it does |
| --- | --- |
| `site` | The business: `name`, `tagline`, `description`, `url`, `logo`, `image` (the picture in link previews, 1200 × 630), `themeColor` (the browser bar on phones), `locale`, `currency`, `timezone`, `contact`, `hours`, `businessType` (for search engines, such as `"Bakery"`) |
| `preset` | `restaurant()` or `retail()`, from `tueely/presets`: the words and addresses for a kind of business |
| `modules` | The modules the site runs, each with its options (below) |
| `admin` | `true` for the admin with the default ways in (Google and the access code), or `{ signIn: ["google", "code", "pin"], codeRole: "manager" }`. Off by default. |
| `vocabulary` | Any word the package uses: `{ "catalog.title": "Food" }`. The keys are in each module's `vocabulary`. |
| `paths` | Move a module's page, by route id: `{ "catalog.index": "food" }` |
| `nav` | The header links: `(links) => [{ href: "/", label: "Home" }, ...links]` |
| `settings` | Defaults for the owner's settings: `{ "catalog.sectionNav": true }` |
| `sitemap` | Add your own pages to `/sitemap.xml`: `(paths) => [...paths, "/about"]` |
| `redirects` | Send an old site's addresses on, permanently: `{ "/menu.html": "/menu" }` |

| Module | Options |
| --- | --- |
| `catalog()` | `stock`: count stock, with a stock page in the admin. `barcodes`: a barcode on each item, for scanning at the till. `pages`: a page for each section and item. |
| `ordering()` | `delivery`: delivery with a fee by distance, and a page for drivers. `till`: a till for sales over the counter. Needs `catalog`. See [the ordering guide](ORDERING.md). |
| `bookings()` | None |
| `enquiries()` | `quotes`: a second form, asking for a quote |
| `gallery()` | None |

To add a module later, list it in `tueely.config.ts`, run `pnpm migrations` and `pnpm db:migrate`, then `pnpm db:migrate:remote` and deploy.

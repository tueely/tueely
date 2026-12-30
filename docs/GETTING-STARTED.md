# Getting started

This guide takes a new business from nothing to a site that's online: its folder, its two addresses, signing in with Google, and the first deploy.

A site is a folder of settings. It says which business it is, what it calls things, and which colours it wears. The `tueely` package brings everything else: every page, the design, the admin, and the command that runs, builds and deploys it. There are no pages to write and nothing to connect.

Every business gets **two sites**: a test site to try things on, and the real one its customers use. Each has its own address, database and files. [The test site and the real site](DEV-AND-PROD.md) says what that means for the people who run it. Here it means that every command is about the test site, unless it says `--prod`.

## What you need

- Node 24, and pnpm 12: `npm install -g pnpm@12`.
- A Cloudflare account. The free plan covers a small site's two Workers and two databases. Photos and files are kept in Cloudflare's R2 storage, which has to be switched on once for an account, in its dashboard under **R2**. That asks for a card, and the first 10 GB are free.
- A Google account, to set up "Sign in with Google" for the admin. That's free too.

## 1. Make its folder

```bash
pnpm dlx tueely new example --name "Example Café"
cd example
pnpm install
pnpm tueely dev
```

Open <http://localhost:5173>. The admin is at <http://localhost:5173/admin>: press **Sign in with Google**, and any address signs in. On your computer something stands in for Google until its secrets are there. Everything after that is as it is online.

The first word after `new` is the client's short name. Its Workers, databases and storage are called after it, so it's hard to change later. The rest can be said now or written into the folder afterwards:

| Option | What it says |
| --- | --- |
| `--name` | What the business is called |
| `--url`, `--test-url` | The addresses of the real site and the test site |
| `--preset` | The kind of business: `restaurant` (unless you say otherwise), `retail`, `appointments` or `school` |
| `--look` | How it looks to begin with: `marigold` (unless you say otherwise), `harbour`, `orchard`, `brick`, `plum`, `rose` or `coal` |
| `--features` | What's on to begin with, in the order of the menu: `catalog,blog,website`. Without it, what that kind of business usually needs. |

### What's in it

```text
example/
├── tueely.config.ts   what the business is, and what it calls things
├── theme.css          how it looks: a ready-made look, and your changes to it
├── public/            its logo, and the picture for link previews
├── migrations/        its database's tables, copied from the package by the command
├── package.json       which version of tueely it's on
└── README.md
```

The app itself, how it's built and where it runs on Cloudflare aren't in it. The command writes those into `.tueely/`, a folder of its own that git ignores, each time it runs. A change in there is lost the next time, so there's nothing to keep up to date and nothing that can go its own way.

**`tueely.config.ts`** looks like this once it's filled in:

```ts
import { defineConfig } from "tueely";
import { everyFeature } from "tueely/features";
import { restaurant } from "tueely/presets";

export default defineConfig({
  site: {
    name: "Example Café",
    description: "Coffee, lunch and cakes by the park.",
    url: "https://example.com", // the real site
    testUrl: "https://example.tuee.ly", // the test site
    // logo: "/logo.svg", // in public/
    themeColor: "#f4a52a", // the browser's bar on phones, and its tab until there's a logo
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
  preset: restaurant(),

  // Every feature is on the admin's Features page. These are on to begin with, in the order of the menu.
  modules: everyFeature({
    on: ["catalog", "ordering", "bookings", "events", "blog", "gallery", "enquiries", "website"],
  }),

  // The admin at /admin, for the owner and the team.
  admin: true,

  // What this business calls things. Every page, message and part of the admin that names one follows.
  names: { "events.event": ["tasting", "tastings"] },

  // What the settings start as, until the owner changes them.
  settings: { "catalog.layout": "list", "catalog.sectionNav": true },
});
```

[Every option](#config) is in a table below, and [FEATURES.md](FEATURES.md) has each feature's own.

**`theme.css`** starts with a look, and has the lines to change it ready to use:

```css
@import "tailwindcss";
@import "tueely/theme.css";
@import "tueely/themes/marigold.css";

@theme {
  /* --color-primary: #1d3f9a; */
  /* --color-primary-foreground: #ffffff; */
}
```

[The website and its look](WEBSITE.md) covers colours, corners and typefaces. The owner can also choose a look and upload a logo in the admin, without a deploy.

What the business writes (pages, posts, items, photos, opening hours) isn't in the folder. It's in the database, and goes in through the admin, whose first page says what's left to do.

### Something to look at

A new site is empty. To see one that's full:

```bash
pnpm tueely dev --sample
```

That gives a new test site on your computer a made-up restaurant's menu, orders, bookings, posts and the rest, dated around today. Any other kind of business gets the same one. A test site that has something in it is left alone. To start over, delete `.tueely/state`.

For real content that's ready before the site is, such as a menu from an old one, write it as SQL in a file called `content.sql` in the folder. A new test site on your computer starts with it, and this puts it on the one online:

```bash
pnpm tueely wrangler d1 execute DB --remote --file content.sql
```

```sql
INSERT INTO catalog_categories (id, name, position) VALUES ('drinks', 'Drinks', 1);
INSERT INTO catalog_items (id, category_id, name, description, price_minor, position)
VALUES ('flat-white', 'drinks', 'Flat white', 'A double espresso with steamed milk.', 450, 1);
```

Money is in the smallest unit of the site's currency: `450` is $4.50.

### Both on your computer

```bash
pnpm tueely dev --prod
```

This is the real site, at <http://localhost:5174>, beside the test site. It starts empty, as it does online, so that [copying between the two](DEV-AND-PROD.md#copying-between-them) can be tried. `pnpm tueely preview`, with or without `--prod`, shows either one built the way it is online.

## 2. Put the test site online

```bash
pnpm tueely wrangler login   # once on each computer
pnpm tueely deploy
```

The first time, this makes a Worker, a database and a file store, all called `tueely-example`, gives the database its tables, and connects the address. The database and the files are kept in the part of the world that the config's `timezone` is in, for good, so check that it's right. After that it brings the database up to date before the new version goes online.

- **With a `testUrl`** the site is at that address. Its domain has to be on the same Cloudflare account, which then makes the DNS record and the certificate.
- **Without one** it's at `https://tueely-example.<your subdomain>.workers.dev`.

It ends by saying which secrets are missing, and those are next.

## 3. Sign in with Google

The admin has one way in: a Google account. That takes a client ID and a client secret from Google, made once, for nothing. [Setting up sign in with Google](ADMIN.md#setting-up-sign-in-with-google) goes through it a step at a time. Then:

```bash
pnpm tueely wrangler secret put GOOGLE_CLIENT_ID
pnpm tueely wrangler secret put GOOGLE_CLIENT_SECRET
```

Each asks for its value and works at once, without another deploy. Anyone with a Google account can now sign in to the test site.

## 4. Put the real site online

When its address and its owner are known:

```bash
pnpm tueely deploy --prod
pnpm tueely wrangler secret put GOOGLE_CLIENT_ID --prod
pnpm tueely wrangler secret put GOOGLE_CLIENT_SECRET --prod
pnpm tueely wrangler secret put ADMIN_EMAILS --prod   # owner@example.com,partner@example.com
```

`ADMIN_EMAILS` are the owners: the addresses of their Google accounts. They let in everyone else on the Team page. The real site is empty until its owner takes over what's ready on the test site, which is the first thing its admin asks: see [opening the real site](DEV-AND-PROD.md#opening-the-real-site), also for an address that still has an older site on it.

An address without a subdomain, such as `example.com`, comes with `www.example.com`, which leads to it.

### Before it's ready

Search engines find a site by themselves, ready or not. They're never shown the test site. To put the real one online for somebody to look at first, ask them to leave it out as well:

```ts
settings: { "core.showInSearch": false },
```

Every page then says so to Google and the others. Anyone with the address still gets in, and a link sent in a chat still comes with its picture. The first page of the admin keeps **Let search engines show the site** on its list until the owner switches it on under Settings, or that line is taken out.

## 5. The other secrets

Each site has its own. Add `--prod` for the real one's.

| Secret | Needed for | Value |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The admin | From Google ([how](ADMIN.md#setting-up-sign-in-with-google)). One pair can serve every site you run. |
| `ADMIN_EMAILS` | The admin of the real site | The owners' Google accounts, separated by commas |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments, with `ordering` | From Stripe ([how](ORDERING.md#payment)): the test key for the test site, the live one for the real site. Without them, customers pay in person. |
| `TELEGRAM_BOT_TOKEN` | `channels`, for what's posted on Telegram | A bot's token ([how](CHANNELS.md#telegram)) |
| `GOOGLE_MAPS_API_KEY` | Optional, with delivery | Looks up addresses with Google instead of OpenStreetMap's Nominatim |
| `GEOCODER_USER_AGENT` | Optional, with delivery through Nominatim | How the site names itself to Nominatim, with a way to reach you: `example-cafe (hello@example.com)` |

They never go in the config or the repository. To use some on your computer, write them in `.dev.vars` for the test site and `.dev.vars.prod` for the real one, a line each. Git ignores both.

```text
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
```

### Email

A site can write to its owner when a message, a booking or an order comes in, and answer the person who sent it. That takes one line in `tueely.config.ts` and an address set up with Cloudflare: see [Email from the site](EMAIL.md). Until then everything still arrives in the admin.

## 6. Upgrade

Read the [changelog](../packages/tueely/CHANGELOG.md) for every version since yours first. Any 0.x minor version may change the API. Then:

```bash
pnpm add tueely@<version>
pnpm tueely dev            # copies new SQL into migrations/, and tries it on your computer
pnpm tueely deploy         # the test site: its tables first, then the new version
pnpm tueely deploy --prod  # the real one, once somebody has looked at the test site
```

Commit `migrations/` with the new version. `deploy` won't start while there's SQL that hasn't been copied. [Migrations and upgrades](MIGRATIONS.md) covers skipped versions, going back a version, and restoring a database.

## What to change where

| To change | Where |
| --- | --- |
| The menu, prices, photos, posts, events, forms, the home page and other pages, opening hours, the announcement, emails, the team | The admin, at `/admin` |
| The logo, colours and corners, and how pages start | The admin's Look page, or `theme.css` and the config's `site` |
| Which features are on | The admin's Features page |
| What things are called | `names` and `vocabulary` in `tueely.config.ts` ([how](FEATURES.md#what-things-are-called)) |
| The business's details to begin with, and its addresses | `tueely.config.ts` |
| Typefaces | `theme.css` ([how](WEBSITE.md#typefaces)) |
| A page or a header that needs code of its own | An [app folder of its own](OWN-APP.md). Look for a way without one first. |

Never edit the package's code for one site: a change every site could use belongs in the package.

### Config

| Option | What it does |
| --- | --- |
| `site` | The business: `name`, `tagline`, `description`, `url` (the real site), `testUrl` (the test site), `secondUrl` ([another address of the real one](DEV-AND-PROD.md#setting-them-up)), `logo`, `logoStyle` (how the logo goes on the brand colour: `"tile"`, `"white"` or `"plain"`), `logoHasName` (`true` when the name is in it), `pageTops` (`"plain"` for pages that start on white instead of the brand colour), `icon` (a square picture for the browser's tab, when the logo is a wide one), `image` (the picture in link previews, 1200 × 630), `themeColor` (the brand colour, for the browser bar on phones and, without a logo, its tab), `locale`, `currency`, `timezone`, `contact` (a phone number shows the way it's written here, and dials from anywhere), `links` (Instagram and the like), `hours`, `businessType` (for search engines, such as `"Bakery"`) |
| `preset` | `restaurant()`, `retail()`, `appointments()` or `school()`, from `tueely/presets`: the words and addresses for a kind of business |
| `modules` | The features the site has. [`everyFeature()`](FEATURES.md#choosing-features) gives it all of them, for the owner to switch on and off. |
| `admin` | `true` for the admin, or `{ openTestSite: false, roles: ["manager", "editor"] }`: only the team gets into the test site, and the roles this business can give ([more](ADMIN.md#roles-and-permissions)). Off by default. |
| `mail` | `{ from: "noreply@example.com" }`: the address the site's email comes from. Without it, no email. [How to set it up](EMAIL.md) |
| `names` | What the business calls its things, one and many: `{ "catalog.item": ["book", "books"] }` |
| `vocabulary` | Any other word the package uses: `{ "catalog.title": "Food" }`. The keys are in each module's `vocabulary`. |
| `paths` | Move a page, by route id: `{ "catalog.index": "food" }` |
| `nav` | The links to begin with, until the owner arranges them: `(links) => [...links, { href: "/press", label: "Press", place: "footer" }]` |
| `settings` | Defaults for the owner's settings: `{ "catalog.layout": "list", "catalog.search": true }` |
| `sitemap` | Add your own pages to `/sitemap.xml`: `(paths) => [...paths, "/press"]` |
| `redirects` | Send an old site's addresses on, permanently: `{ "/menu.html": "/menu" }` |

### The command

| Command | What it does |
| --- | --- |
| `tueely dev` | Runs the test site on this computer. `--port` for another port, `--sample` for made-up content when it's new. |
| `tueely preview` | The same, built the way it is online |
| `tueely deploy` | Puts the test site online, with its database and storage. `--no-address` leaves its own address alone for now, [while that shows an old site](DEV-AND-PROD.md#opening-the-real-site). |
| `tueely wrangler …` | Asks Cloudflare something about it: `tueely wrangler secret list`, `tueely wrangler tail` |
| `tueely build` | Only builds it |
| `tueely new` | Makes a client's folder. In a repository with a `clients/` folder, it goes in there. |
| `tueely migrations` | Copies new SQL from the package into `migrations/`. `dev` does that by itself. `--check` only says what's missing. |
| `tueely sample` | Writes the made-up content as SQL. `--replace` empties the whole database first: only for a demo. |

The first five are about the test site, unless you add `--prod`.

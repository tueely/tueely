# tueely &mdash; Tueely's SMB & Restaurant NPM Package

Tueely's open-source npm package for restaurants and other small businesses (SMBs), from shops and salons to schools and charities: a finished website, with its menu, catalogue or classes, online ordering, delivery and shipping, bookings, forms, events, a blog, a till and an admin, on Cloudflare Workers, React Router and D1. See it at [demo.tuee.ly](https://demo.tuee.ly).

```bash
pnpm add tueely
```

New site? [Getting started](https://github.com/tueely/tueely/blob/main/docs/GETTING-STARTED.md) has every file it needs, and the steps to a live site: its D1 database and tables, the admin's secrets, and deploying. There are no pages to write: a site is its config, its colours, its logo and photos, and a few files that only import.

## Features

Each is a module: `modules: [catalog(), ordering({ till: true }), blog(), website()]`. The owner can switch any of them off and on again in the admin. [Every feature, with its options](https://github.com/tueely/tueely/blob/main/docs/FEATURES.md).

| Import | What it gives a business |
| --- | --- |
| `tueely/website` | The home page, a page for visiting, questions and answers, a help button, and any page the owner puts together from sections |
| `tueely/catalog` | What it sells: photos, prices, sales, choices, sold out, stock, barcodes, search |
| `tueely/ordering` | A cart, checkout with Stripe or paying in person, the order board, history and sales; `ordering({ delivery, shipping, till })` |
| `tueely/bookings` | Tables or appointments, with times from the opening hours, and a diary to confirm them |
| `tueely/services` | What it does, or the classes and camps it runs, with prices, days and whether there's room |
| `tueely/events` | What's on, with sign-up until it's full |
| `tueely/blog` | Posts from several writers, with review, scheduling and older versions |
| `tueely/gallery` | Photos the owner uploads |
| `tueely/reviews` | What customers say, read before it goes up |
| `tueely/enquiries` | A contact form and, with `enquiries({ quotes: true })`, one to ask for a price, with an inbox |
| `tueely/forms` | Forms the owner writes, with the answers in one place |
| `tueely/channels` | What it posts on Telegram and YouTube, on its own site by itself: classes to listen to, videos, photos, files and live sessions |
| `tueely/giving` | A page to support the place: amounts, goals, bank details, other ways to help |
| `tueely/sharing` | Flyers and cards people send to friends or print |
| `tueely/loyalty` | A stamp card on a customer's phone |
| `tueely/jobs` | Open jobs, and applications |
| `tueely/newsletter` | A list of people who want news |
| `tueely/insights` | How many people visit and what they look at, without cookies |

Every one has a `/server` entry with its queries (`tueely/blog/server`), for a page of a site's own, and those with something to draw have a `/ui` entry (`tueely/blog/ui`).

## The rest

| Import | What it is |
| --- | --- |
| `tueely` | `defineConfig`, `defineModule`, `definePreset`, `resolveSite`, and plain functions for opening hours, contact details, prices and search engines |
| `tueely/site`, `tueely/site/server`, `tueely/site/entry-server` | The default root layout, its loader, and the server entry: `app/root.tsx` and `app/entry.server.tsx` pass them on |
| `tueely/routes` | `tueelyRoutes(config)`: the whole of `app/routes.ts` |
| `tueely/server` | `createTueelyHandler` (also serves `/robots.txt`, `/sitemap.xml` and redirects), `getTueely`, `getPageMeta`, staff sign-in |
| `tueely/presets` | `restaurant()`, `retail()`, `appointments()`, `school()`: words, addresses and defaults for a kind of business |
| `tueely/features` | `listFeatures()`, `createModules()`: for anything that offers a choice of features |
| `tueely/ui` | The components the package's pages are made of |
| `tueely/admin`, `tueely/admin/server` | The admin's page frame, panels and charts, for admin pages of a site's own |
| `tueely/vite` | `tueely()` Vite plugin |
| `tueely/theme.css`, `tueely/themes/*.css` | The design tokens, and ready-made looks: `marigold`, `harbour`, `orchard`, `brick`, `plum`, `rose`, `coal` |
| `npx tueely migrations`, `npx tueely sample` | Copy module migrations into a site; write a made-up business to fill a new one with |

## A site's details

A site's details go in its config, and the header, footer, pages and search engines all read them from there:

```ts
site: {
  name: "Example Café",
  url: "https://example.com",
  description: "Coffee and pastries by the park.",
  logo: "/logo.svg", // beside the name at the top; also `logoStyle` for the brand colour, `icon` for the browser tab
  image: "/og.jpg", // the picture in link previews, 1200 × 630
  themeColor: "#1d3f9a", // the browser bar on phones
  contact: {
    phone: "+1 416 555 0123",
    email: "hello@example.com",
    address: { street: "12 Example Street", city: "Toronto", region: "ON", postalCode: "M5V 2T6", country: "CA" },
  },
  hours: { mon: "closed", tue: "08:00-16:00", fri: "08:00-16:00, 18:00-01:00" }, // a day left out is closed
},
admin: true, // the admin at /admin, for the owner and staff
mail: { from: "noreply@example.com" }, // so the site can send email: see the guide
redirects: { "/menu.html": "/menu" }, // an old site's addresses, sent on for good
```

With the admin on, the owner changes the name, contact details and hours there, along with the look, holidays, settings, the features that are on and the team, and each module adds its own pages. The guides: [the website and its look](https://github.com/tueely/tueely/blob/main/docs/WEBSITE.md), [the blog](https://github.com/tueely/tueely/blob/main/docs/BLOG.md), [the admin and sign-in](https://github.com/tueely/tueely/blob/main/docs/ADMIN.md), [email](https://github.com/tueely/tueely/blob/main/docs/EMAIL.md), [ordering, Stripe, shipping and the till](https://github.com/tueely/tueely/blob/main/docs/ORDERING.md), [channels from Telegram and YouTube](https://github.com/tueely/tueely/blob/main/docs/CHANNELS.md), [pictures of posts](https://github.com/tueely/tueely/blob/main/docs/PICTURES.md).

Needs React 19.2.7+, React Router 8.5+ and Vite 8. Runs on Cloudflare Workers with D1.

Pre-release: anything may change in any 0.x minor version. Source, docs and issues: https://github.com/tueely/tueely

Licence: [MPL-2.0](./LICENSE). The typefaces and icons have their own, in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).

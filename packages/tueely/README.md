# tueely &mdash; Tueely's SMB & Restaurant NPM Package

Tueely's open-source npm package for restaurants and other small businesses (SMBs): the website, menu or catalogue, online ordering, delivery, bookings, a till and an admin, on Cloudflare Workers, React Router and D1.

```bash
pnpm add tueely
```

New site? [Getting started](https://github.com/tueely/tueely/blob/main/docs/GETTING-STARTED.md) has every file it needs, and the steps to a live site: its D1 database and tables, the admin's secrets, and deploying.

| Import | What it is |
| --- | --- |
| `tueely` | `defineConfig`, `defineModule`, `definePreset`, `resolveSite`, and plain functions for opening hours, contact details, prices and search engines |
| `tueely/server` | `createTueelyHandler` (also serves `/robots.txt`, `/sitemap.xml` and redirects), `getTueely`, `getSiteData`, `getPageMeta`, staff sign-in |
| `tueely/ui` | `SiteHeader`, `SiteFooter`, `Price`, `OpenStatus`, `HoursTable`, `ContactDetails`, `Announcement`, `JsonLd`, form fields |
| `tueely/admin`, `tueely/admin/server` | The admin's page frame and sections, for admin pages of a site's own |
| `tueely/routes` | `tueelyRoutes(config)` for `app/routes.ts` |
| `tueely/vite` | `tueely()` Vite plugin |
| `tueely/catalog` | The catalog module: items, categories, prices and sales, choices such as a size, sold-out, stock, barcodes, search, a page per item |
| `tueely/catalog/server`, `tueely/catalog/ui` | `listCatalog`, `listFeaturedItems`, `searchCatalog`, `filterCatalog`, `catalogTags`, `tagLabel`, `catalogStructuredData`; `ItemCard` |
| `tueely/ordering` | Online ordering: cart, checkout with Stripe or pay in person, the order board, history and sales; `ordering({ delivery, till })` |
| `tueely/ordering/server`, `tueely/ordering/ui` | Orders, payments and sales figures; `AddToCart`, `CartBar` |
| `tueely/bookings`, `tueely/bookings/server` | Table or appointment requests, and an inbox to confirm them |
| `tueely/enquiries`, `tueely/enquiries/server` | A contact form and, with `enquiries({ quotes: true })`, a quote form, with an inbox |
| `tueely/gallery`, `tueely/gallery/server`, `tueely/gallery/ui` | Photos the owner uploads: a gallery page, `PhotoGrid` and `Showcase` |
| `tueely/presets` | `restaurant()`, `retail()` presets |
| `tueely/theme.css` | Design tokens |
| `npx tueely migrations` | Copy module migrations into a site |

A site's details go in its config, and the header, footer, pages and search engines all read them from there:

```ts
site: {
  name: "Example Café",
  url: "https://example.com",
  description: "Coffee and pastries by the park.",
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
redirects: { "/menu.html": "/menu" }, // an old site's addresses, sent on for good
```

With the admin on, the owner changes opening hours, holidays, settings and the team there, and each module adds its own pages: the catalog, orders, bookings, messages, photos. How staff sign in, and the secrets each way needs, is in [the admin guide](https://github.com/tueely/tueely/blob/main/docs/ADMIN.md). Taking orders, Stripe and the till are in [the ordering guide](https://github.com/tueely/tueely/blob/main/docs/ORDERING.md).

Needs React 19.2.7+, React Router 8.5+ and Vite 8. Runs on Cloudflare Workers with D1.

Pre-release: anything may change in any 0.x minor version. Source, docs and issues: https://github.com/tueely/tueely

Licence: [MPL-2.0](./LICENSE).

# tueely

## 0.3.0

### Minor Changes

- [#27](https://github.com/tueely/tueely/pull/27) [`af61535`](https://github.com/tueely/tueely/commit/af6153570d5e058c723c6bcd81f1d594a8e4b3b5) Thanks [@ayshushus](https://github.com/ayshushus)! - An admin for owners and staff, online ordering with delivery and a till, bookings, enquiries, a photo gallery, and a fuller catalog.
  
  - **Admin** (`admin: true` in the config): staff sign in with Google, a shared access code or a PIN, as owner, manager, staff or driver. Every site gets a team page, opening hours with holidays and short days, a settings page built from every module's settings, an activity log, and an announcement for the top of the site. The secrets each way in needs are in `docs/ADMIN.md`. `tueely/admin` gives a site's own admin pages the same frame.
  - **ordering** (new, `tueely/ordering`): the cart, checkout with Stripe or payment in person, the customer's order page, the order board (it checks for new orders every 15 seconds and can chime), order history with a spreadsheet download, and sales figures. `ordering({ delivery: true })` adds delivery priced by distance, with a driver's page. `ordering({ till: true })` adds a till for sales over the counter, collecting orders and refunds, with receipts, and a manager's PIN for discounts and refunds a cashier can't give. See `docs/ORDERING.md`.
  - **bookings** (new, `tueely/bookings`): a booking form with times from the opening hours, and an inbox to confirm or decline requests. With ordering on too, the order board lists today's bookings.
  - **enquiries** (new, `tueely/enquiries`): a contact form, and with `enquiries({ quotes: true })` a quote form asking for a date and how many guests, with an inbox. Both forms turn away bots and limit how often one address can send.
  - **gallery** (new, `tueely/gallery`): photos the owner uploads and arranges, on a gallery page with a full-screen viewer. `tueely/gallery/ui` shows them on a site's own pages.
  - **catalog:** sale prices, brands and units, choices with prices (a size, extras), stock with "Only 3 left" for items given a level, items kept off online ordering or archived, barcodes and codes for the till, and a search box behind the `catalog.search` setting, off by default. `catalog({ pages: true })` gives each category and item a page of its own, with structured data, listed in the sitemap. The admin edits all of it, photos included: they're kept in an R2 bucket bound as `MEDIA`, or in D1 without one. `tueely/catalog/ui` exports `ItemCard`.
  - **Presets:** the restaurant preset calls bookings "Reservations", at `/reservations`, and the quote form "Catering", at `/catering`. The retail preset calls the order board "Online orders". Both name the new category and item pages: `/menu/:category` and `/dish/:item`, and `/products/:category` and `/product/:item`.
  - **Site config:** `redirects` sends old addresses on with a 301 (`{ "/menu.html": "/menu" }`), and `site.themeColor` colours a phone's browser bar. With the admin on, the Worker also serves `/manifest.webmanifest`, so staff can add the till or the board to a tablet's home screen.
  - **The sitemap** lists the pages modules keep in the database, and still answers when one can't list them.
  - **Admin, staff and API pages**, and site pages with a customer's details such as their order, are sent with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
  - **New in `tueely/ui`:** form fields (`Field`, `Input`, `Select`, `TextArea`, `Checkbox`, `Button`, `BotTrap`), `Notice`, `Badge`, `Announcement`, `HoursChanges`, `ImageField` and `useIsStaffPage`.
  - **New theme tokens:** `--color-danger` and `--color-success`, each with a `-foreground`.
  
  **Breaking changes:**
  
  - `getSiteData` is now async: `await getSiteData(context, request)`. It reads the owner's hours and announcement from the database. `SiteData` is the awaited type.
  - In `defineModule`, `permissions` is an object, `{ "gift-cards.sell": { label: "gift-cards.permission.sell", roles: ["manager"] } }`, instead of a list of keys. The catalog's unused `catalog.view` permission is gone.
  - `ResolvedRoute.module` holds only the module's `name` and `package`.
  - `TueelyServerContext` has a `mode`, `"development"` or `"production"`. `createTueelyHandler` takes it as an option, `"production"` by default.
  - A path renamed in a preset or config keeps the route's parameters: `menu/:category`, not `menu`.
  - Preset wording keys for modules that didn't exist yet changed: `ordering.board.title` is now `ordering.admin.board`, and `bookings.resource` and `enquiries.title` are gone.
  - `CatalogItem` has new fields, so code that builds one by hand, such as a test, needs them.
  
  **Upgrading a site:** this release adds core migration `0002_staff.sql` and catalog migration `0003_selling.sql`, and each new module brings its own. Run `tueely migrations` in the site, then apply the migrations to its database before deploying, because the catalog page reads the new columns. Wherever the site calls `getSiteData(...)`, such as its root loader and a page showing the hours, change it to `await getSiteData(...)` in an `async` loader. Everything else stays as it was until the site turns it on. To turn on the admin, set `admin: true`, add the secrets in `docs/ADMIN.md`, and leave the site's header and footer out of staff pages with `useIsStaffPage()`.

## 0.2.0

### Minor Changes

- [#9](https://github.com/tueely/tueely/pull/9) [`93186b4`](https://github.com/tueely/tueely/commit/93186b4b363b38511d07e949c82b75e5e83ac6ba) Thanks [@ayshushus](https://github.com/ayshushus)! - Opening hours, contact details, a better menu page, and what search engines and link previews read.
  
  - **Site details in the config:** `site.description`, `site.url`, `site.image` (the link-preview picture), `site.contact` (address, phone, email) and `site.hours` (for example `{ mon: "closed", tue: "11:30-14:30, 17:00-22:00", fri: "17:00-01:00" }`). Mistakes in hours, `timezone` or `url` stop the build with a message saying what's wrong.
  - **`getSiteData(context, request)`** also returns `hours` (open now or not, and the week), `contact`, and `structuredData` for search engines. Passing `request` is optional, and `getSiteData(context)` still works.
  - **New in `tueely/ui`:** `OpenStatus`, `HoursTable`, `ContactDetails` and `JsonLd`.
  - **New in `tueely/server`:** `getPageMeta(context, request, { title })` gives a page its title, description, canonical address and link preview.
  - **`createTueelyHandler`** serves `/robots.txt` and `/sitemap.xml`, built from the config. These addresses used to show the not-found page, which search engines read as "everything allowed". The new robots.txt allows everything too. A site's own `public/robots.txt` still wins, and `seoFiles: false` turns both off. The config's new `sitemap` option adds a site's own pages.
  - **Catalog:** items can have tags (vegetarian, spicy, gluten-free), shown on the item and offered as filters (`?tag=vegetarian`) once any item has one. The page tells search engines about the whole menu, with prices and sold-out items. A bar of section links that stays at the top while scrolling is available behind the `catalog.sectionNav` setting, off by default. `tueely/catalog/server` adds `filterCatalog`, `catalogTags`, `tagLabel` and `catalogStructuredData`.
  - **Presets** set the business type search engines are told: `Restaurant` or `Store`. A site can set its own with `site.businessType`.
  - **`SiteHeader`:** on narrow screens, anything passed as children (such as `<OpenStatus>`) wraps below the navigation instead of squeezing it.
  
  **Upgrading a site:** this release adds catalog migration `0002_tags.sql`. Run `tueely migrations` in the site, then apply the migrations to its database before deploying, because the catalog page reads the new column.

## 0.1.0

### Minor Changes

- [#3](https://github.com/tueely/tueely/pull/3) [`43ac395`](https://github.com/tueely/tueely/commit/43ac395e7eb73f8caf2f54c64b14ac0ed7b1756c) Thanks [@ayshushus](https://github.com/ayshushus)! - First pre-release of `tueely`, as one package. Includes the site config and module system, `tueely/server` (Worker handler, request context, settings), `tueely/ui`, `tueely/routes`, the `tueely/vite` plugin, the catalog module, restaurant and retail presets (`tueely/presets`), theme tokens, and the `tueely migrations` command. Expect breaking changes in any 0.x minor release.

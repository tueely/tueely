# tueely

## 0.4.1

### Patch Changes

- [#31](https://github.com/tueely/tueely/pull/31) [`9dde694`](https://github.com/tueely/tueely/commit/9dde694acd5b34ce796eb319114bcbefbc3d001f) Thanks [@reyzzprjkt](https://github.com/reyzzprjkt)! - ui: the footer's year follows the site's time zone, so it no longer changes on screen around New Year

## 0.4.0

### Minor Changes

- [#30](https://github.com/tueely/tueely/pull/30) [`2160cb5`](https://github.com/tueely/tueely/commit/2160cb57aa9fde57f965ee062a755dd11ecca459) Thanks [@ayshushus](https://github.com/ayshushus)! - A finished website and a new admin, made in the package, so a site is a config, a theme and a few imports. A blog with writers and editors, eight more features, and a page to switch any of them off.
  
  **This release changes how every site looks**, also one that turns nothing on. The package's pages (the menu, items, checkout, bookings, contact, gallery, the admin, the till) are redrawn, in the site's own colours, typefaces and corners. **How a site works stays as it was** until someone switches something on. Look at a site before deploying it: see "Upgrading a site" below.
  
  - **The default website** (new, `tueely/site`): the frame around every page, with a header that folds on phones, a cart that slides in, a footer with the hours and address, and pages for "not found" and errors. `app/root.tsx` passes it on in two lines, `app/routes.ts` is `export default tueelyRoutes(config)`, and there are no pages to write. See `docs/WEBSITE.md` and the new `docs/GETTING-STARTED.md`.
  - **Ready-made looks:** `@import "tueely/themes/harbour.css"`, or `marigold`, `orchard`, `brick`, `plum`, `rose` or `coal`. They're set in Bayon and Archivo, which come with the package and are served from the site itself.
  - **The admin**, redrawn for a phone and a desk alike: a home page with what needs an answer, the figures and what's left to set up; search over its pages with `Ctrl K`; and three pages of its own. **Look** picks a ready-made look or a brand colour, the corners and the logo. **Business details** has the name, address, phone and links. **Features** switches parts of the site off and on, at once and without losing anything.
  - **blog** (new, `tueely/blog`): posts by topic, with photos, a feed, structured data and earlier versions. Writers send posts for review; editors publish them, schedule them or send them back with a note. See `docs/BLOG.md`.
  - **Two new roles**, for the website only: an **editor** runs its pages, posts, events and photos, and a **writer** writes posts. Neither sees orders or money. Nobody's role changes.
  - **website** (new, `tueely/website`): a home page the owner edits and rearranges, a page for visiting, questions and answers, any page the owner writes, the people on the About page, and the order of the links at the top.
  - **events, services, reviews, loyalty, jobs, newsletter, insights** (new, each `tueely/<name>`): sign-up until an event is full; what a business does, bookable with **bookings**; reviews read before they go up; a stamp card on a customer's phone; open jobs and applications; a mailing list; and visits counted without cookies. See `docs/FEATURES.md`.
  - **`appointments()`**, a third preset, for a salon, a clinic or a garage: what they do comes first, then a time for it.
  - **`tueely/features`** lists every feature with its options in a preset's words, and makes the modules for the ones someone chose, for anything that offers a choice of features.
  - **`tueely sample`** writes a made-up restaurant's content as SQL, dated around today, for a demo or a new site on your own computer.
  - **Site config:** `site.links` (Instagram and the like, at the foot of every page) and `site.icon` (a square picture for the browser's tab, when the logo is a wide one). Without either, the tab shows the name's first letter.
  - **bookings:** a diary by day, booking a service, and adding someone who phoned. **catalog:** a list layout with the setting `catalog.layout`. **enquiries, gallery, ordering:** the same features, redrawn.
  - **New in `tueely/ui`:** `Sign`, `Photo`, `PageHeader`, `SectionHeading`, `MoreLink`, `Questions`, `Markdown`, `Sheet`, `Dropdown`, `Switch`, `useAnswer` and a set of icons. **In `tueely/admin`:** charts, `EmptyState`, `FilterTabs`, `MarkdownEditor`, `PhotoField` and others.
  - **New theme tokens:** `--color-ink`, `--color-link`, `--color-ring`, `--color-chart`, `--color-primary-hover`, `--color-primary-soft`, `--radius-photo`, `--radius-control`, and `--display-*` for how headlines are set. Every one has a default, taken from the tokens a site already sets where there is one.
  
  **Breaking changes:**
  
  - Wording keys for buttons and headings the new pages don't have are gone, such as `catalog.admin.markSoldOut` and `ordering.sales.split`. One a site still sets is ignored. The photo fields' words are `core.photo.*` on every page now, and what a site wrote under the old names (`catalog.field.photo*`, `catalog.admin.photo*` and `gallery.admin.photo*`) still shows.
  
  **What stays switched off until a site asks for it:**
  
  - The menu as a list with a bar of its sections: `settings: { "catalog.layout": "list", "catalog.sectionNav": true }`, or the same two on the admin's Settings page. Without them it's cards, as before.
  - A header that stays at the top while the page scrolls, and one without the tagline: `<SiteHeader sticky tagline={false}>`. The new frame has both.
  - The package's page for a missing address or an error. A site with an `ErrorBoundary` of its own keeps that one, for the package's pages too.
  - Everything new: the features, the Look, Business details and Features pages, and the two roles. Only the owner can open Business details and Features, until they let a role in on the team page. The Look page isn't in the admin of a site that draws its own frame, because nothing there would use it.
  
  **Fixed, on every site:**
  
  - After a form is sent, its answer or the first thing wrong with it comes into view. On a long form, "Saved." was above the screen.
  - Photos uploaded in the admin are kept by the browser and found by image search. They were sent as private, so a visitor downloaded them again on every page.
  - A big photo is made smaller in the browser before it's uploaded. One straight from a phone was often refused for its size.
  - A new item or category goes last in a list that was arranged by hand. It went to the top.
  
  Every other option, setting, permission, address, word customers read, component and export of 0.3.0 is as it was, and a site made for it builds without a change to its files. A test in the package now compares each change with the last release, to keep it that way. A site in another language has about forty new words to translate, for what's new on the redrawn pages: `core.nav.*`, `core.notFound.*`, `core.error.*`, and in `ordering.checkout.*`, `ordering.order.*` and `bookings.*`.
  
  **Upgrading a site:** this release adds core migration `0003_levels.sql` and bookings migration `0002_service.sql`, and each new feature brings its own. Run `tueely migrations`, then apply the migrations to its database before deploying, because the team page and the bookings read the new columns. Then look at every page of the site on a phone and a computer. To move a site that draws its own frame onto the new one, follow "Sites from before there was one" in `docs/WEBSITE.md`.

### Patch Changes

- [#30](https://github.com/tueely/tueely/pull/30) [`2160cb5`](https://github.com/tueely/tueely/commit/2160cb57aa9fde57f965ee062a755dd11ecca459) Thanks [@ayshushus](https://github.com/ayshushus)! - Looking for an order by more than 48 letters, such as a long email address, no longer ends in an error: Cloudflare's database refuses longer patterns. `sqlContains` in `tueely/server` is the same search for a site's own queries.

- [#30](https://github.com/tueely/tueely/pull/30) [`2160cb5`](https://github.com/tueely/tueely/commit/2160cb57aa9fde57f965ee062a755dd11ecca459) Thanks [@ayshushus](https://github.com/ayshushus)! - A site without opening hours, or one that's open through the night, takes orders for as soon as possible in the last minutes before midnight too. It used to say it had stopped for the day.

- [#25](https://github.com/tueely/tueely/pull/25) [`ab6d522`](https://github.com/tueely/tueely/commit/ab6d5221bed61bb55da00858e5a68f3a54b8e33d) Thanks [@dchaudhari7177](https://github.com/dchaudhari7177)! - cli: reject unknown options and extra arguments before copying migrations. A misspelled `--check` now exits with an error and leaves your files untouched.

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

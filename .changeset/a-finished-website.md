---
"tueely": minor
---

A finished website and a new admin, made in the package, so a site is a config, a theme and a few imports. A blog with writers and editors, eight more features, and a page to switch any of them off.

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

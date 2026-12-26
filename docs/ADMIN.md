# The admin and staff sign-in

The admin is where a business's own people change their site and run their day: the catalog and stock, orders, bookings, messages, pages and posts, photos, opening hours, how the site looks, which features are on, and the team. It's part of the package, not a module ([why](ARCHITECTURE.md#the-admin-is-not-a-module)). Every module adds its own pages and links to it.

It's off until a site turns it on. Without it, a site has no admin or staff pages at all, and nothing to sign in to.

```ts
// tueely.config.ts
export default defineConfig({
  // …
  admin: true,
  // or choose the ways in, and the role the shared access code gives:
  admin: { signIn: ["google", "pin"], codeRole: "manager" },
});
```

With it on, the site gains `/admin` and its pages, the sign-in page at `/admin/sign-in`, uploaded photos and files at `/media/…`, and the full-screen staff pages modules add, such as the till at `/till` and the driver's page at `/driver`. Every admin and staff page is kept out of caches and search engines.

Then `tueely migrations` copies the admin's tables (`core_staff`, `core_sessions` and others) into the site with the modules' own, ready to apply.

Admin and staff pages draw their own frame, in the site's colours. The root layout from `tueely/site` leaves the site's header and footer out on them. A site with [a root of its own](WEBSITE.md#a-frame-of-a-sites-own) does the same by asking `useIsStaffPage()`.

## Finding the way around

The sidebar groups the pages by what they're for: day to day, selling, the website, customers, and managing the place. Each person sees only what their role may open, and only for features that are on. `Ctrl K` (`⌘K` on a Mac) opens a search over all of it. On a phone the sidebar is a menu, and tables turn into lists.

![The admin's home page: what needs an answer, the day's figures, a chart of two weeks' sales and the best sellers](images/admin.webp)

The home page answers "what needs me now?". From the top, it shows:

- **What's left to set up:** an address, opening hours, a logo, something to sell. It goes once everything's done.
- **What needs an answer:** new orders, deliveries to make, booking requests, messages, forms people sent in, posts waiting to be published, new reviews and job applications, each with its count.
- **Figures:** sales today and this week against the week before, visits, who's booked today, a chart of two weeks' sales. Each module adds its own, for the people allowed to see them.
- **What's next:** the coming bookings and events, and what sells best.

## Ways to sign in

| Way | For | Needs |
| --- | --- | --- |
| `google` | Owners and staff with a Google account | `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Owners are listed in `ADMIN_EMAILS`; everyone else is added on the team page by email. |
| `code` | A quick shared way in, without accounts | `ADMIN_ACCESS_CODE`, at least 8 characters. Whoever signs in with it gets `codeRole` (default `manager`). |
| `pin` | A till or a kitchen tablet where people take turns | `OWNER_PIN` (4 to 8 digits) for the owner; staff get their own PIN on the team page. |

The default is `["google", "code"]`. Every way needs `SESSION_SECRET`: a random string of at least 32 characters, used to hash PINs and to tell which code or PIN started a session. Changing it signs out everyone who came in with the access code or the owner's PIN, and every staff PIN has to be set again. Changing `ADMIN_ACCESS_CODE` or `OWNER_PIN` signs out everyone who used the old one.

Set each one as a Worker secret, never in `wrangler.jsonc` or the repository:

```sh
openssl rand -base64 48 | wrangler secret put SESSION_SECRET
wrangler secret put ADMIN_EMAILS          # owner@example.com,partner@example.com
wrangler secret put GOOGLE_CLIENT_ID
wrangler secret put GOOGLE_CLIENT_SECRET
```

For local development, put the same names in `.dev.vars`, which stays out of git. On `localhost` in development mode, the sign-in page also offers a button that signs in as the owner, so a developer can work on the admin without any secrets. It never appears on a deployed site.

### Google

Create an OAuth client of type "Web application" in the Google Cloud console, with `https://<the site>/admin/auth/google` as an authorised redirect URI (and `http://localhost:5173/admin/auth/google` for development). Owners listed in `ADMIN_EMAILS` can always sign in, so a mistake on the team page can't lock the owner out.

### Keeping guesses out

Wrong codes and PINs are counted. From one address, after 10 wrong codes or 8 wrong PINs in 15 minutes, that address waits. Across everyone, after 30 wrong codes or 40 wrong PINs in a day, that way in pauses for the rest of the day, so nobody can work through every PIN. A PIN pad on a device someone trusted (the "trust this device" box when signing in) keeps working through a pause, so the till doesn't stop on a busy day. The same limits cover a manager's PIN typed at the till to approve a discount or a refund.

Sessions are a random token in a cookie (`__Host-tueely_session` over https). The database keeps only its SHA-256, so a copy of the database can't be used to sign in. A session lasts 30 days from its last use, or 12 hours with a PIN. Every request reads the person's role again, so a change on the team page applies at once, and taking someone off it signs them out.

## Roles and permissions

| Role | Is |
| --- | --- |
| Owner | Everyone in `ADMIN_EMAILS`, and the `OWNER_PIN`. Can do everything, always. |
| Manager | Runs the place: what's sold, hours, settings, refunds, reports and the website. |
| Editor | Runs the website: pages, posts, events, reviews, photos, channels and flyers, and writes the forms. Sees no orders, no money, and nothing people sent in with a form. |
| Staff | Takes and makes orders, answers bookings and messages. |
| Writer | Writes posts, which an editor or a manager publishes. Sees nothing else. |
| Driver | Sees the deliveries and marks them delivered. |

People can give a role to those below their own, never to themselves or above. How posts pass from a writer to the site is in [Writing posts](BLOG.md#who-can-do-what).

Each module lists what it lets people do, and the roles that can do it by default:

```ts
permissions: {
  "bookings.manage": { label: "bookings.permission.manage", roles: ["manager", "staff"] },
},
```

On the team page the owner can change which role may do what. The admin's links and pages follow those choices, and every admin page checks the permission again on the server with `requireStaff(context, request, "bookings.manage")`.

Four permissions belong to the owner alone until they give them to a role: the team, the business's details, switching features on and off, and seeing what each item costs the business.

## One person at a time

Two people changing the same page would undo each other's work without knowing. So whoever opens a page, a post or a form first has it. The next person sees who that is, can read it, and gets the boxes once the first one is done: when they leave, or a minute or two after their browser was last heard of. If it can't wait, "Take over" passes it on at once, and the first person is told. What they had typed stays on their screen to copy.

Saving checks it once more. So even with two tabs, or a computer that slept through lunch, nothing is written over something newer.

This covers pages and the home page, posts, forms, events, services, jobs, flyers, channels, and the pages for support and shipping. In an admin page of a site's own, give `editing("press.page", id, updatedAt)` from the loader to `<EditingLock>` in `tueely/admin`, and check `editingProblem` in the action.

## What the owner can change

| Page | What |
| --- | --- |
| Look | One of the ready-made looks or a brand colour, the corners, how pages start, and the logo, with a preview. [More](WEBSITE.md#what-the-owner-can-change) |
| Business details | The name, what it says under it, phone, email, address, and links such as Instagram. The header, footer, contact page and search engines all follow. |
| Hours | The week's opening hours, and special days: a holiday closed, Christmas Eve until 3 p.m. The config's hours are the starting point. |
| Features | Switch parts of the site on and off. Their pages and links go at once and nothing is deleted. [More](FEATURES.md#switching-a-feature-off) |
| Settings | Every module's settings with a label: tax, delivery fees, how far ahead people can book, how posts and services are listed, the announcement at the top of the site, whether search engines may show it. Each is checked before it's saved. |
| Pictures | A picture of any page to post or print, and the [short addresses](PICTURES.md#short-addresses) to put on them |
| Email | Where notices go, which ones to get, and the automatic replies in the owner's words. On a site that [sends email](EMAIL.md). |
| Team | Who can sign in, their role, PINs, and what each role may do |
| Activity | Who changed what, and when: prices, refunds, discounts, posts, pages, pauses |
| Each module's pages | The catalog, stock, orders, prices for shipping, bookings, messages, the home page and other pages, the menu and its buttons, forms, posts, events, photos and [the rest](FEATURES.md) |

The config stays the starting point for all of it: what the owner saves is kept in the database and wins, and most pages have a way back to what the site was built with.

### Text on the site's own pages

The home page and any page the owner adds are edited in the admin, under Pages. A page a developer wrote can let the owner change its words too. Give the site a small module of its own (`package: "."`, so its files are found in the site's folder) with a setting for each piece of text:

```ts
// modules/press.ts in the site
import { defineModule } from "tueely";

export const press = defineModule({
  name: "press",
  package: ".",
  settings: {
    "press.headline": { default: "Photos and facts for articles", label: "press.setting.headline", input: { kind: "text", maxLength: 90 } },
  },
  vocabulary: { "press.title": "Press page", "press.setting.headline": "Headline" },
});
```

Add `press` to the config's `modules`. The setting appears on the admin's settings page under "Press page", and the page's loader reads it with `getTueely(context).settings.get("press.headline")`.

## Photos and other files

Photos uploaded in the admin (catalog items, posts, pages, events, the gallery, the logo) are kept in an R2 bucket bound as `MEDIA`, up to 8 MB each. Without one, they're kept in the D1 database, up to 1.5 MB each, which suits a small site. The browser makes a large photo smaller before it's sent, so one straight from a phone fits either way. Only JPEG, PNG, WebP and AVIF are accepted, checked by their contents rather than their names.

Other files go to the same two places: a flyer's PDF, recordings from a computer, and what people attach to a form or a job application.

| | With an R2 bucket | Without one |
| --- | --- | --- |
| A file from staff | Up to 1 GB, sent in parts | Up to 1.5 MB |
| A file someone attaches | Up to 10 MB | Up to 1.5 MB |

Sound, PDF and Word files and photos are accepted, checked by their contents. A file someone attached opens only for staff who may read what came with it, and one that nothing on the site uses is deleted after two days.

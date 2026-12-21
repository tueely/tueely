# The admin and staff sign-in

The admin is where a business's own people change their site and run their day: the catalog and stock, orders, bookings, messages, photos, opening hours, settings and the team. It's part of the package, not a module ([why](ARCHITECTURE.md#the-admin-is-not-a-module)). Every module adds its own pages and links to it.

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

With it on, the site gains `/admin` and its pages, the sign-in page at `/admin/sign-in`, uploaded photos at `/media/…`, and the full-screen staff pages modules add, such as the till at `/till` and the driver's page at `/driver`. Every admin and staff page is kept out of caches and search engines.

Admin and staff pages draw their own frame, so the site's root layout leaves out its header and footer on them. The same layout can show the owner's announcement:

```tsx
// app/root.tsx
import { Outlet } from "react-router";
import { getSiteData } from "tueely/server";
import { Announcement, SiteFooter, SiteHeader, useIsStaffPage } from "tueely/ui";
import type { Route } from "./+types/root";

export async function loader({ context, request }: Route.LoaderArgs) {
  return getSiteData(context, request);
}

export default function App({ loaderData }: Route.ComponentProps) {
  const { site, nav, announcement } = loaderData;
  const staffPage = useIsStaffPage();
  return (
    <>
      {staffPage ? null : <Announcement text={announcement} />}
      {staffPage ? null : <SiteHeader site={site} nav={nav} />}
      <Outlet />
      {staffPage ? null : <SiteFooter site={site} />}
    </>
  );
}
```

Then `tueely migrations` copies the admin's tables (`core_staff`, `core_sessions` and others) into the site with the modules' own, ready to apply.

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
| Manager | Runs the place: the catalog, hours, settings, refunds, reports. |
| Staff | Takes and makes orders, answers bookings and messages. |
| Driver | Sees the deliveries and marks them delivered. |

Each module lists what it lets people do, and the roles that can do it by default:

```ts
permissions: {
  "bookings.manage": { label: "bookings.permission.manage", roles: ["manager", "staff"] },
},
```

On the team page the owner can change which role may do what. The admin's links and pages follow those choices, and every admin page checks the permission again on the server with `requireStaff(context, request, "bookings.manage")`.

## What the owner can change

| Page | What |
| --- | --- |
| Hours | The week's opening hours, and special days: a holiday closed, Christmas Eve until 3 p.m. The config's hours are the starting point. |
| Settings | Every module's settings with a label: tax, delivery fees, how far ahead people can book, the announcement at the top of the site. Each is checked before it's saved. |
| Team | Who can sign in, their role, PINs, and what each role may do |
| Activity | Who changed what, and when: prices, refunds, discounts, pauses |
| Each module's pages | The catalog, stock, orders, bookings, messages, photos |

### Text on the site's own pages

A site's own pages, such as its home page, can let the owner change their words too. Give the site a small module of its own (`package: "."`, so its files are found in the site's folder) with a setting for each piece of text:

```ts
// modules/home.ts in the site
export const home = defineModule({
  name: "home",
  package: ".",
  settings: {
    "home.headline": { default: "Fresh every day", label: "home.setting.headline", input: { kind: "text", maxLength: 90 } },
  },
  vocabulary: { "home.title": "Home page", "home.setting.headline": "Headline" },
});
```

The setting appears on the admin's settings page under "Home page". The home page's loader reads it with `getTueely(context).settings.get("home.headline")`.

## Photos

Photos uploaded in the admin (catalog items, the gallery) are kept in an R2 bucket bound as `MEDIA`, up to 8 MB each. Without one, they're kept in the D1 database, up to 1.5 MB each, which suits a small catalog. Only JPEG, PNG, WebP and AVIF are accepted, checked by their contents rather than their names.

# The admin and staff sign-in

The admin is where a business's own people change their site and run their day: the catalog and stock, orders, bookings, messages, pages and posts, photos, opening hours, how the site looks, which features are on, and the team. It's part of the package, not a module ([why](ARCHITECTURE.md#the-admin-is-not-a-module)). Every module adds its own pages and links to it.

It's off until a site turns it on. Without it, a site has no admin or staff pages at all, and nothing to sign in to. A site made with [`tueely new`](GETTING-STARTED.md) has it on.

```ts
// tueely.config.ts
export default defineConfig({
  // …
  admin: true,
  // or, to let only the team into the test site, and to use only some of the roles:
  admin: { openTestSite: false, roles: ["manager", "editor"] },
});
```

With it on, the site gains `/admin` and its pages, the sign-in page at `/admin/sign-in`, uploaded photos and files at `/media/…`, and the full-screen staff pages modules add, such as the till at `/till` and the driver's page at `/driver`. Every admin and staff page is kept out of caches and search engines.

Everybody signs in with their own Google account. That's the only way in: there are no passwords, PINs or access codes to make up, pass on or change when someone leaves.

Admin and staff pages draw their own frame, in the site's colours. The root layout from `tueely/site` leaves the site's header and footer out on them. A site with [a root of its own](WEBSITE.md#a-frame-of-a-sites-own) does the same by asking `useIsStaffPage()`.

## Finding the way around

The sidebar groups the pages by what they're for: day to day, selling, the website, customers, and managing the place. Each person sees only what their role may open, and only for features that are on. On a phone the sidebar is a menu, and tables turn into lists.

**Find a page** is at the top of the sidebar, and beside the menu on a phone. `Ctrl K` (`⌘K` on a Mac) opens it anywhere. It takes a word or two, and finds:

- the admin's pages, also by what people call them: "staff" and "access" find Team;
- pages of the site, and leads to where each is changed: "teachers" opens the page with the teachers on it;
- one post, person, class or item by its own name;
- a setting: "tax" finds the box it's in;
- a feature that's switched off, for people who may switch it on.

A site that calls things by other names is found by those, and by the usual ones too. Nothing has to be listed anywhere for that: it comes from the pages, words and settings of the features ([how](ARCHITECTURE.md#a-module)).

![The admin's home page: what needs an answer, the day's figures, a chart of two weeks' sales and the best sellers](images/admin.webp)

The home page answers "what needs me now?". From the top, it shows:

- **What's left to set up:** an address, opening hours, a logo, something to sell. It goes once everything's done.
- **What needs an answer:** new orders, deliveries to make, booking requests, messages, forms people sent in, posts waiting to be published, new reviews and job applications, each with its count.
- **Figures:** sales today and this week against the week before, visits, who's booked today, a chart of two weeks' sales. Each module adds its own, for the people allowed to see them.
- **What's next:** the coming bookings and events, and what sells best.

## Signing in

The sign-in page has one button: **Sign in with Google**. Any address works that a Google account was made with. That can be Gmail, or an address somewhere else such as Yahoo, Outlook, Rocketmail or the business's own. Someone whose address has no Google account yet makes one with it, for nothing, and keeps their address: [Google's page](https://accounts.google.com/signup) has "Use your existing email".

Who gets in depends on [which of the two sites](DEV-AND-PROD.md) it is:

| On | Who gets in |
| --- | --- |
| The test site | Anyone with a Google account, as an owner, to try everything. With `admin: { openTestSite: false }`, only the team. |
| The real site | The owners named in `ADMIN_EMAILS`, and everybody on its Team page |
| Your own computer | Any address you type. Something stands in for Google until its secrets are there. |

A person is called by their address until they or an owner write a name.

Someone who isn't on the team and signs in to the real site is told so, and shows up on the Team page under **Asked to be let in**. An owner can let them in there and choose their role. That helps when nobody knows which address somebody will use: ask them to sign in once.

### Setting up sign in with Google

This is done once, by whoever looks after the site. It's free, and one setup can serve all the sites you run.

1. Open the [Google Cloud console](https://console.cloud.google.com/) with a Google account that will stay with you, and make a project. Its name is only for you.
2. In that project, open **Google Auth Platform** and press **Get started**. Give the app the name people know (the business's, or yours when it serves several), an address for questions, and **External** as its audience.
3. Under **Clients**, press **Create client** and choose **Web application**. Under **Authorized redirect URIs**, add one for each site:

   ```text
   https://example.com/admin/auth/google
   https://example.tuee.ly/admin/auth/google
   http://localhost:5173/admin/auth/google     only to try Google itself on your computer
   ```

4. Copy the **client ID** and the **client secret**. The secret is shown only now. If it gets lost, **Add secret** on the client's page makes another.
5. Under **Audience**, press **Publish app**, so that it says **In production** and not **Testing**. The site asks Google for nothing but the address, so there's no list of testers to keep and no review to wait for. Until Google has verified the app's name, which is up to you, people see the site's domain there instead.
6. Give both to each site, as secrets:

   ```bash
   tueely wrangler secret put GOOGLE_CLIENT_ID
   tueely wrangler secret put GOOGLE_CLIENT_SECRET

   tueely wrangler secret put GOOGLE_CLIENT_ID --prod
   tueely wrangler secret put GOOGLE_CLIENT_SECRET --prod
   tueely wrangler secret put ADMIN_EMAILS --prod     # owner@example.com,partner@example.com
   ```

A new site later is another line in step 3 and the same two secrets. If the sign-in page says that something is missing, it names it. If Google says `redirect_uri_mismatch`, the address in step 3 isn't exactly the site's, or was added just now: Google says a change can take from five minutes to a few hours.

`ADMIN_EMAILS` are the people who are always owners, whatever the Team page says, so a mistake there can't lock the owner out. The real site needs it. The test site needs it only when it's closed. A real site without `ADMIN_EMAILS` and without a team lets in whoever signs in first, as its owner, so set it before the address is known.

### What keeps it safe

- Google checks who somebody is, with their password, their phone or whatever else they've set up there. The site never sees any of it. It asks Google for the account's address and nothing else.
- A person is known by Google's own number for their account. An address only finds their place on the team the first time, and it has to be one that Google has checked.
- A session is a random token in a cookie (`__Host-tueely_session` over https). The database keeps only its SHA-256, so a copy of the database can't be used to sign in. It lasts 30 days from its last use.
- Every request reads the person's role again. A change on the Team page applies at once, and taking someone off it signs them out.
- After 20 sign-ins that didn't work within 15 minutes, an address on the internet has to wait.

## Roles and permissions

| Role | Is |
| --- | --- |
| Owner | Can do everything, always. A place can have several. The people in `ADMIN_EMAILS` are owners for good. |
| Manager | Runs the place: what's sold, hours, settings, refunds, reports and the website. |
| Editor | Runs the website: pages, posts, events, reviews, photos, channels and flyers, and writes the forms. Sees no orders, no money, and nothing people sent in with a form. |
| Staff | Takes and makes orders, uses the till, answers bookings and messages. |
| Writer | Writes posts, which an editor or a manager publishes. Sees nothing else. |
| Driver | Sees the deliveries and marks them delivered. |

A site has the roles that one of its features has something for: a place that delivers nothing has no drivers. `admin: { roles: [...] }` in the config names them instead.

### The team

The Team page lists everybody who can sign in, with their address, their role and when they were last there. An owner can:

- **add someone** by the address of their Google account. Nothing is sent to them, so tell them yourself;
- **let in** someone who signed in and asked;
- **move someone up or down**, up to owner;
- **pause** someone, which keeps their place, or take them off.

Owners can do that for anyone but themselves. Someone else who may manage the team can give and change only the roles below their own. An owner who's named in `ADMIN_EMAILS` can only be changed there.

How posts pass from a writer to the site is in [Writing posts](BLOG.md#who-can-do-what).

### What each role can do

Each module lists what it lets people do, and the roles that can do it by default:

```ts
permissions: {
  "bookings.manage": { label: "bookings.permission.manage", roles: ["manager", "staff"] },
},
```

Lower on the Team page the owner can change which role may do what. The admin's links and pages follow those choices, and every admin page checks the permission again on the server with `requireStaff(context, request, "bookings.manage")`.

Five permissions belong to the owner alone until they give them to a role: the team, the business's details, switching features on and off, copying between the test site and the real one, and seeing what each item costs the business.

## From a page to its editor

Someone who's signed in has a button on every page of the site they may change: **Edit this page**. It goes to that page's editor, or to that very program, post or event. Visitors never see it, and their pages carry nothing for it.

The page's editor has everything the page shows, also what's kept somewhere else. The people and the questions on it open right there, over the page. A program, a post or a form has an editor of its own, one press away, with a link back to the page at the top. So nobody has to know that the teachers on "About us" are kept under People, because another page may show them too.

**Pages** lists every page the site has: the ones the owner wrote, and the ones that come with the features, each with a way to where it's changed. A module says where that is with [`editors`](ARCHITECTURE.md#a-module).

## One person at a time

Two people changing the same page would undo each other's work without knowing. So whoever opens a page, a post or a form first has it. The next person sees who that is, can read it, and gets the boxes once the first one is done: when they leave, or a minute or two after their browser was last heard of. If it can't wait, "Take over" passes it on at once, and the first person is told. What they had typed stays on their screen to copy.

Saving checks it once more. So even with two tabs, or a computer that slept through lunch, nothing is written over something newer.

This covers pages and the home page, posts, forms, events, services, jobs, flyers, channels, and the pages for support and shipping. In an admin page of a site's own, give `editing("press.page", id, updatedAt)` from the loader to `<EditingLock>` in `tueely/admin`, and check `editingProblem` in the action.

## What the owner can change

| Page | What |
| --- | --- |
| Look | One of the ready-made looks or a brand colour, the corners, how pages start, and the logo, with a preview. [More](WEBSITE.md#what-the-owner-can-change) |
| Business details | The name, what it says under it, phone, email, address, and links such as Instagram. The header, footer, contact page and search engines all follow. |
| Hours | The week's opening hours, and special days: closed for staff training, open until midnight for a night market. The config's hours are the starting point. |
| Features | Switch parts of the site on and off. Their pages and links go at once and nothing is deleted. [More](FEATURES.md#switching-a-feature-off) |
| Settings | Every module's settings with a label: tax, delivery fees, how far ahead people can book, how posts and services are listed, the announcement at the top of the site, whether search engines may show it. Each is checked before it's saved. |
| Pictures | A picture of any page to post or print, and the [short addresses](PICTURES.md#short-addresses) to put on them |
| Email | Where notices go, which ones to get, and the automatic replies in the owner's words. On a site that [sends email](EMAIL.md). |
| Test site | What's ready goes from the test site to the real one, and the test site is brought up to date. [More](DEV-AND-PROD.md#copying-between-them) |
| Team | Who can sign in, their role, and what each role may do |
| Activity | Who changed what, and when: prices, refunds, discounts, posts, pages, pauses |
| Each module's pages | The catalog, stock, orders, discounts and refunds that [wait for a manager](ORDERING.md#the-till), prices for shipping, bookings, messages, the home page and other pages, the menu and its buttons, forms, posts, events, photos and [the rest](FEATURES.md) |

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

Photos uploaded in the admin (catalog items, posts, pages, events, the gallery, the logo) are kept in an R2 bucket bound as `MEDIA`, up to 8 MB each. The `tueely` command makes one for each of the two sites. A site with [an app folder of its own](OWN-APP.md) can do without: photos are then kept in the D1 database, up to 1.5 MB each, which suits a small site. The browser makes a large photo smaller before it's sent, so one straight from a phone fits either way. Only JPEG, PNG, WebP and AVIF are accepted, checked by their contents rather than their names.

Other files go to the same two places: a flyer's PDF, recordings from a computer, and what people attach to a form or a job application.

| | With an R2 bucket | Without one |
| --- | --- | --- |
| A file from staff | Up to 1 GB, sent in parts | Up to 1.5 MB |
| A file someone attaches | Up to 10 MB | Up to 1.5 MB |
| All that people attach in a day | Up to 1 GB | Up to 100 MB |

Sound, PDF and Word files and photos are accepted, checked by their contents. A file someone attached opens only for staff who may read what came with it, and one that nothing on the site uses is deleted after two days.

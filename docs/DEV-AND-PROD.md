# The test site and the real site

Every business has two sites, and both stay online:

- **The test site** (DEV) is for trying things on: a new page, another look, a feature nobody's sure about, a new version of the package.
- **The real site** (PROD) is the one its customers use.

```
        THE REAL SITE (PROD)                                    THE TEST SITE (DEV)
        example.com                                             example.tuee.ly

  ┌──────────────────────────────┐    bring it up to date     ┌──────────────────────────────┐
  │ its own database             │ ─────────────────────────▶ │ its own database             │
  │ its own photos and files     │    now and then            │ its own photos and files     │
  │ its own team                 │                            │ anyone can sign in           │
  │                              │ ◀───────────────────────── │                              │
  │ real orders and messages     │    put what's ready on     │ practice orders and messages │
  └──────────────────────────────┘    the real site           └──────────────────────────────┘
```

They run the same code, and share nothing else. What someone does on one never shows on the other until it's copied. The test site doesn't turn into the real one on the day a business opens: it stays what it is, and the real one begins beside it.

## How they differ

| | The test site | The real site |
| --- | --- | --- |
| Its address in the config | `testUrl` | `url` |
| Who gets into the admin | Anyone with a Google account, as an owner ([to close it](#who-gets-into-the-test-site)) | Only people the owner let in |
| What comes in | Practice orders, bookings and messages | Real ones |
| Cards | Only Stripe's test keys work, so nobody pays | Real ones |
| Emails | Only to people who have signed in to it | To everyone they're for |
| Search engines | Told to leave it out, always | Shown, unless the owner [asked them to wait](GETTING-STARTED.md#before-its-ready) |
| How to tell which one it is | A band across the top of every page, and "Test site" in the admin | Neither |

The band says "This is the test site. Nothing on it is real.", and leads to the real one. The words are `core.testSite.band` in the config's `vocabulary`.

## Copying between them

On the real site, the admin has a page called **Test site**. It copies in both directions. The test site has the same page, and there it only says how it's done, or that the real site isn't open yet: the real site can reach the test site, and the test site can't reach the real one at all.

![The Test site page: the two sites side by side, and under them what's new on the test site, with two things ticked to go on the real one](images/testsite.webp)

| | Bring the test site up to date | Put something on the real site |
| --- | --- | --- |
| Direction | Real to test | Test to real |
| When | The usual one. Before trying something, so that it's tried on what's really there. | When something made on the test site is ready for everybody |
| What happens | Everything written on the test site is replaced by what's on the real one. What was only tried out there goes. | Only what's ticked goes over. Nothing on the real site is deleted. |

**What goes along** is what the business wrote: pages, posts, items and their prices, programs, events, questions and answers, forms, flyers, channels, short addresses, photos and files, the settings, the look, and which features are on.

**What never leaves its site** is what people sent or did there, and who runs it: orders, bookings, messages, answers to forms, sign-ups, applications, stamp cards, the newsletter's list, visits, and the team. So nobody's name, phone number or order ever reaches the test site, where more people can look.

### Putting something on the real site

The page lists what's on the test site and not on the real one, or not the same there, by what it is: pages, posts, programs, settings. Tick what's ready.

- What it can't do without comes along: a new item's category, the photos in a post, the people on a page.
- **Newer here** marks something that was changed on the real site after it was on the test site. Taking it would put the older one back, so it isn't ticked with the rest.
- Something whose address is in use on the real site can't be taken until one of the two has another.
- How many of an item are left, and whether it's sold out, stay as they are on the real site. So do the addresses that get notices.

A copy happens all at once or not at all. If something goes wrong halfway, both sites are as they were.

### A week with both

1. On the real site, press **Bring it up to date**. The test site is a copy of what's really there.
2. On the test site, write the new page, move things around, try the feature. Show it to whoever has to agree. Nothing changes for customers.
3. On the real site, tick what's ready.

For a typing mistake or a new photo nobody needs the test site. Change it on the real one, and it comes along the next time the test site is brought up to date.

### Undoing a copy

Cloudflare can put a database back to how it was at any minute of the last 30 days on its paid plan, and of the last 7 on the free one:

```bash
pnpm tueely wrangler d1 time-travel restore DB --timestamp 2027-02-03T09:30:00Z --prod
```

**Everything saved on that site since then is lost, orders included.** For one page or one post, change it back by hand, or take it from the test site again.

### Who can copy

The owner, and anyone whose role they give "Copy between the test site and the real one" to, on the Team page. The activity log says who copied what, and when.

## Who gets into the test site

Anyone who finds a test site's address can sign in with their Google account and change everything on it. That's what it's for: whoever should have a look needs no invitation. It's made so that this can't hurt:

- nothing on it is real, and nothing it can reach is;
- it writes emails only to people who have signed in to it;
- people there see each other's addresses shortened, such as "sa…@example.com";
- its short addresses lead only to its own pages;
- it takes 1 GB of photos and files at most, since somebody pays for its storage. There's room again once it's brought up to date;
- one press on the real site puts everything on it back.

Two things are left to people. Don't put anything on a test site that isn't for everyone to see. And look at what you take over from it, above all prices and payment details, because somebody else may have written it. The page where you tick things says so too.

To let only the team in, as on the real site:

```ts
// tueely.config.ts
admin: { openTestSite: false },
```

## Setting them up

Give each its address:

```ts
// tueely.config.ts
site: {
  name: "Example Café",
  url: "https://example.com",
  secondUrl: "https://example.main.tuee.ly", // the real site too
  testUrl: "https://example.tuee.ly",
},
```

| | Leads to | Whose it is |
| --- | --- | --- |
| `url` | The real site. Its links, its emails and search engines use this one. | The business's own domain |
| `secondUrl` | The real site as well, always. Search engines are told to leave it out. | Yours. The real site is there before the business's domain leads to it, and when something is wrong with that domain. |
| `testUrl` | The test site | Yours |

`secondUrl` can be left out. Cloudflare makes the DNS record and the certificate for each address by itself, also for one with several parts like `example.main.tuee.ly`: its domain, `tuee.ly`, only has to be on the account. Whoever signs in at an address needs it on [Google's list](ADMIN.md#setting-up-sign-in-with-google).

The [`tueely` command](GETTING-STARTED.md) does the rest. Everything it does is about the test site, unless it's asked for the real one with `--prod`:

| | The test site | The real site |
| --- | --- | --- |
| On your computer | `pnpm tueely dev`, at <http://localhost:5173> | `pnpm tueely dev --prod`, at <http://localhost:5174> |
| Online | `pnpm tueely deploy` | `pnpm tueely deploy --prod` |
| Its secrets | `pnpm tueely wrangler secret put <name>` | the same, with `--prod` |
| Its database | `pnpm tueely wrangler d1 execute DB --remote --command "…"` | the same, with `--prod` |
| Its Worker, its database and its file storage are called | `tueely-example` | `tueely-example-prod` |

The first deploy of each makes its database and its storage, in the part of the world that the config's `timezone` is in. They [stay there](COSTS.md#what-keeps-it-quick), so have that right first. Both can run on one computer at the same time, each with a database of its own there too, so copying between them can be tried before anything's online. There each leads to the other at the port beside its own, so with `--port 3000` for the test site, give the real one `--port 3001`.

A site can also have only one of the two addresses. With only `testUrl` it's a demo. With only `url` it's a real site on its own, and its admin has no Test site page.

### Opening the real site

The real site starts empty, whatever is on the test site. Its owner signs in, and the first thing on the list is **Take over what's ready on the test site**. Everything there is ticked: they untick what isn't ready, and it's all on the real site at once.

**When there's a site at the address already**, get the new one ready before it takes the address over:

1. Run `pnpm tueely deploy --prod --no-address`. The real site is then only at its `secondUrl` or, without one, at an address of Cloudflare's, `https://tueely-example-prod.<your subdomain>.workers.dev`. Search engines are told to leave both out. Add the one it's at to [Google's list](ADMIN.md#setting-up-sign-in-with-google) as well. The test site leads there until the real one has its own address.
2. Sign in there, take over what's ready on the test site, and look at everything. The old site stays what it is.
3. Have the domain on the same Cloudflare account, with every DNS record it has now. Without the records for email, email to the domain stops arriving.
4. Run `pnpm tueely deploy --prod`. It asks before it takes the address from the old site. From then on the address shows the new one, with everything on it. The `secondUrl` goes on working, and Cloudflare's own doesn't.
5. Connect Telegram and Stripe now, not before: both are told the site's address.

### In an app folder of its own

A site that [keeps its own app folder](OWN-APP.md) tells its Worker which of the two it is, in `wrangler.jsonc`, and lets the real one reach the test one:

```jsonc
// The real site's
"vars": { "SITE_ENV": "prod" },
"d1_databases": [
  { "binding": "DB", "database_name": "example-prod", "database_id": "…", "migrations_dir": "migrations" },
  { "binding": "TEST_DB", "database_name": "example", "database_id": "…", "migrations_dir": "migrations" }
],
"r2_buckets": [
  { "binding": "MEDIA", "bucket_name": "example-prod" },
  { "binding": "TEST_MEDIA", "bucket_name": "example" }
]
```

The test site's has `"SITE_ENV": "dev"` and only its own `DB` and `MEDIA`. A Worker that doesn't say which one it is counts as the real one, so a forgotten line closes a site and never opens it.

## New versions

A new version of the package goes on the test site first, and on the real one once somebody has looked. In between, the two are on different versions, for as long as you like:

```
                              the test site                     the real site
 pnpm tueely deploy           0.6.0: new tables, then code      0.5.0, as it was
 (look at it, days or weeks)  0.6.0                             0.5.0
 pnpm tueely deploy --prod    0.6.0                             0.6.0: new tables, then code
```

- **The version is part of what's put online.** A deploy builds the package that's in the folder at that moment into the Worker. Nothing on a site ever looks for a newer one, so a release on npm changes no site.
- **Each database knows which migrations it has had.** A deploy gives that one site's database the ones it doesn't have yet, and doesn't touch the other's.
- **Copying works in between:** only the tables and columns that both have are copied.
- **To see what each is on:** `pnpm tueely wrangler deployments status`, and with `--prod` for the real one. Every deploy is noted with its version.

The folder has one version number, in `package.json`, for whichever site is deployed next. To change something on the real site while the test site is ahead, set the older version there again, run `pnpm install` and `pnpm tueely deploy --prod`, then put the newer one back. The migrations of the newer version may stay in the folder: they only add, and the older code goes on working with them.

To take a deploy back, `pnpm tueely wrangler rollback --prod` puts the code before it online again in seconds. The database stays as it is.

[Migrations and upgrades](MIGRATIONS.md#upgrading-a-client) has the steps.

## What each site needs of its own

- **Telegram.** A bot brings posts to one site at a time. Connect it to the test site to try it. When it's right, connect it to the real one, and take the pages over. Photos and recordings on the test site then come by way of the real one. [Channels](CHANNELS.md#telegram)
- **Stripe.** The test keys on the test site, the live ones on the real site. [Payment](ORDERING.md#payment)
- **Google.** One Google client can serve both. Add each site's address to its list. [Signing in](ADMIN.md#setting-up-sign-in-with-google)

## In a module

A module says which of its tables hold what the business wrote, in `content`, and which hold what people sent or did, in `stays`. A test checks that every table is one or the other. [ARCHITECTURE.md](ARCHITECTURE.md#what-can-be-copied) has both.

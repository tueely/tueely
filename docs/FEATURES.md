# Features

Everything a site can have, one by one. Each is a module in the package. A site has the ones its config lists, and with the admin on, the owner can switch any of those off and on again, on the Features page.

```ts
// tueely.config.ts
modules: [catalog({ pages: true }), ordering({ till: true }), bookings(), blog(), website()],
```

Whichever a site has, it comes out whole. The menu, the buttons in the header, the home page and the admin are put together from the features that are on, so there's nothing to edit when one is added or taken away.

## The list

Names are the plain ones. A preset gives each the words of a kind of business: the catalog is a restaurant's Menu, a shop's Products and a salon's Shop.

| Feature | What visitors get | What staff get |
| --- | --- | --- |
| [`website`](#website) | The home page, a page for visiting, questions and answers, and any page the owner writes | An editor for each, the people on the About page, and the order of the links at the top |
| [`catalog`](#catalog) | What the business sells: photos, prices, choices, sold out | Items, categories and prices; optionally stock and barcodes |
| [`ordering`](#ordering) | A cart, checkout for pickup or delivery, and a page to follow the order | The order board, history, sales figures; optionally a till and a driver's page |
| [`bookings`](#bookings) | A day, a time inside the opening hours, and how many people | A diary, to confirm each one, and to add those who phone |
| [`services`](#services) | What the business does, with prices and how long each takes | A list to edit, in groups |
| [`events`](#events) | What's on, and signing up until it's full | Each event's guest list |
| [`blog`](#blog) | Posts by topic, with a feed | Writing, reviewing, scheduling, older versions ([guide](BLOG.md)) |
| [`gallery`](#gallery) | A page of photos, with the best ones on the home page | Uploading, captions, order |
| [`reviews`](#reviews) | What customers say, and a form to say it | Reading each one before it goes up, and answering it |
| [`enquiries`](#enquiries) | A contact form, and optionally one to ask for a price | One inbox for both |
| [`loyalty`](#loyalty) | A stamp card on their phone | Finding a card by its code or a phone number, stamping it, giving the reward |
| [`jobs`](#jobs) | Open jobs, and a form to apply | The jobs, and who applied |
| [`newsletter`](#newsletter) | A place to leave an email, on every page | The list, to download |
| [`insights`](#insights) | Nothing: no cookie and no banner | How many people come, what they look at and where they found the site |

`ordering` needs `catalog`. Every other feature works alone, and does more next to its neighbours: people choose a service when they book, orders and bookings share the kitchen's board, and the home page shows a little of everything.

## Choosing features in code

A site imports the features it wants, so only those end up in its Worker. For anything that offers all of them (a sign-up form, an account page, a script that sets a site up), there's `tueely/features`:

```ts
import { createModules, listFeatures } from "tueely/features";
import { restaurant } from "tueely/presets";

// Every feature, in a restaurant's words: name, title, a sentence about it, an icon, its options,
// the features it needs and the ones it works well with.
const choices = listFeatures(restaurant());

// The modules for a config, from the names someone chose. What a feature needs comes along.
const modules = createModules(["ordering", "blog"], { ordering: { till: true } });
```

A name or an option that doesn't exist is an error, so a stored choice can't quietly lose a feature.

## Switching a feature off

There are two ways, for two people:

| | Who | What happens |
| --- | --- | --- |
| On the admin's **Features** page | The owner | At once, without a deploy. Its pages answer "not found", and its links, buttons, settings and admin pages go. Whatever needs it goes too. |
| By taking it out of `tueely.config.ts` | A developer | With the next deploy. The same, and its code is no longer in the Worker. |

Either way its tables stay, so nothing is lost and switching it back on brings everything back.

When the owner switches one off, links they wrote to its pages go too: "book a table" in an answer stays as words, and a photo that led there stays as a photo. With `website` off, the site's own address opens the first page of its menu.

## Each feature

Pages are at the addresses below unless a preset or the config's `paths` moves them. Settings are on the admin's Settings page.

### website

The parts of a site that aren't about one feature. The home page shows a section from every other feature that's on and has something to show, in the order the owner likes. [WEBSITE.md](WEBSITE.md) has the details.

- **Pages:** `/`, `/visit`, `/faq`, and `/<name>` for each page the owner writes: about us, privacy, how we source our coffee.
- **A site's own pages win:** a `route("about", ...)` listed before the package's in `app/routes.ts` shows instead.
- **Tables:** `website_pages`, `website_faqs`, `website_people`.

### catalog

```ts
catalog({ stock: true, barcodes: true, pages: true });
```

| Option | What it adds |
| --- | --- |
| `stock` | Counts per item, with a stock page: deliveries in, counts, write-offs, and what's running low |
| `barcodes` | A barcode on each item, for scanning at the till |
| `pages` | A page for each category and item, for a shop with many products |

- **Pages:** `/catalog`, and with `pages`, `/catalog/<category>` and `/item/<item>`.
- **Settings:** cards or a list, a bar of category links that stays at the top, a search box, whether to show prices and sold-out items.
- **Tables:** `catalog_categories`, `catalog_items`, `catalog_option_groups`, `catalog_options`, `catalog_stock_movements`.

### ordering

```ts
ordering({ delivery: true, till: true });
```

| Option | What it adds |
| --- | --- |
| `delivery` | Delivery with a fee by distance, and a page for drivers |
| `till` | A till for sales over the counter, with receipts, refunds and the cash-up |

[ORDERING.md](ORDERING.md) covers it all: payment, timing, stock, delivery and the till.

- **Pages:** `/checkout`, `/order/<token>`, `/my-orders`, `/receipt/<token>`.
- **Tables:** `ordering_orders`, `ordering_order_lines`, `ordering_events`, `ordering_payments`, `ordering_guest_orders`, `ordering_stripe_events`, `ordering_geocode_cache`.

### bookings

A request, not an instant booking: someone reads it and calls or writes back. The times offered follow the opening hours, special days included. Nothing is sent automatically yet.

- **Pages:** `/book`.
- **Settings:** whether bookings are open, whether to ask how many people, the most in a group, how far ahead, how much notice, the last booking before closing, and the minutes between times.
- **With `services`:** people say which one it's for. A service's own page has the button.
- **Tables:** `bookings_requests`.

### services

Haircuts, repairs, lessons, private hire. A price can be fixed, "from", by the hour, by the person, free, or "ask us", which leads to the quote form when there is one.

- **Pages:** `/services` and `/services/<service>`.
- **Tables:** `services_groups`, `services_items`.

### events

Each event says how people get in: sign up on its own page until it's full, buy a ticket somewhere else, or just turn up. A cancelled event keeps its page and says so.

- **Pages:** `/events`, `/events/<event>`, and a calendar file for each.
- **In the admin:** a copy of an event for a week later, the guest list with who came, and a spreadsheet of it. Cancelling an event tells nobody by itself: the page lists who to call.
- **Tables:** `events_events`, `events_guests`.

### blog

Posts with photos, topics, drafts, review, scheduling and older versions, for people with different levels of access. [BLOG.md](BLOG.md) is about using it.

- **Pages:** `/blog`, `/blog/topic/<topic>`, `/blog/<post>`, and a feed at `/blog/feed.xml`.
- **Settings:** posts on a page, and whether to show who wrote them.
- **Tables:** `blog_posts`, `blog_topics`, `blog_versions`.

### gallery

- **Pages:** `/gallery`.
- **For a page of the site's own:** `PhotoGrid` and `Showcase`, from `tueely/gallery/ui`.
- **Tables:** `gallery_photos`.

### reviews

Someone reads each review before it goes up. Nobody can change what it says, and the business can answer under it. Good ones said elsewhere can be added, with where they're from. There's no average and no star rating for search engines: a business can't fairly mark itself, and Google ignores it when it does.

- **Pages:** `/reviews`.
- **Settings:** whether people can write new ones.
- **Tables:** `reviews_reviews`.

### enquiries

```ts
enquiries({ quotes: true });
```

`quotes` adds a second form, asking for a price: a date, how many people, and what it's for. A restaurant's says Catering.

- **Pages:** `/contact`, and with `quotes`, `/quote`.
- **Tables:** `enquiries_messages`.

### loyalty

A customer makes a card with their name and phone number, and shows its six letters at the counter. Staff find it, stamp it, and give the reward when it's full. A full card starts a new one. There's no app and no password. The card stays on the phone it was made on, and opens on another with the number and the code. Whoever lost the code asks at the counter, where staff can find a card by name or number.

- **Pages:** `/rewards`, and `/rewards/card/<token>` for each card.
- **Settings:** stamps to a reward, what the reward is, what earns a stamp, and the small print. The home page only promises a reward once the owner has said what it is.
- **Tables:** `loyalty_cards`, `loyalty_events`.

### jobs

Each open job tells search engines about itself, so it turns up in job searches. With nothing open, people can still leave a letter, unless the owner switches that off.

- **Pages:** `/jobs` and `/jobs/<job>`.
- **Tables:** `jobs_openings`, `jobs_applications`.

### newsletter

People join in the footer of every page, or on a page of its own, and leave with one press. The site doesn't send newsletters: the owner downloads the list, with each person's own link to leave, for whatever they send emails with.

- **Pages:** `/newsletter`, and `/newsletter/leave/<token>`.
- **Tables:** `newsletter_subscribers`.

### insights

Visits a day, the pages people open, where they came from, and phones against computers. To count a person once a day without a cookie, their address and browser are mixed with a random key made that day. The next day both are deleted, so nobody can work back from a count to a person. Search engines and signed-in staff aren't counted.

- **Pages:** none on the site. In the admin, Visitors.
- **Tables:** `insights_pages`, `insights_visits`, `insights_today`, `insights_keys`.

## Every site has

The tables behind settings, the admin and sign-in: `core_settings` (what the owner changed), `core_staff`, `core_sessions`, `core_trusted_devices` and `core_rate_events` (the team, who is signed in, and wrong codes), `core_activity` (who changed what), and `core_media` (uploaded photos, unless they go to R2).

Money is stored in the smallest unit of the site's currency: `1295` is $12.95.

## Not in the package

What one business does its own way is built in that site: a page in `app/routes/`, or a module of its own ([how](ARCHITECTURE.md#customising-a-client-the-rungs)). What every business could use is a feature here. [ARCHITECTURE.md](ARCHITECTURE.md#where-module-lines-go) has the questions that decide which it is.

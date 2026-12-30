# Features

Everything a site can have, one by one. Each is a module in the package. Every site can have all of them: the config says which ones are on to begin with, and the owner switches any of them on and off, on the admin's Features page.

```ts
// tueely.config.ts
modules: everyFeature({
  on: ["catalog", "ordering", "bookings", "blog", "website"], // in the order of the menu
  ordering: { till: true },
}),
```

Whichever a site has, it comes out whole. The menu, the buttons in the header, the home page and the admin are put together from the features that are on, so there's nothing to edit when one is added or taken away.

## The list

Names are the plain ones. A preset gives each the words of a kind of business: the catalog is a restaurant's Menu and a shop's Products, and services are a school's Programs.

| Feature | What visitors get | What staff get |
| --- | --- | --- |
| [`website`](#website) | The home page, a page for visiting, questions and answers, any page the owner writes, and a help button | An editor for each, made of sections; the people and their teams; the links and buttons at the top |
| [`catalog`](#catalog) | What the business sells: photos or covers, prices, choices, sold out | Items, categories and prices; optionally stock and barcodes |
| [`ordering`](#ordering) | A cart, checkout for pickup, delivery or the post, and a page to follow the order | The order board, history, sales figures; optionally a till, a driver's page and packing slips |
| [`bookings`](#bookings) | A day, a time inside the opening hours, and how many people | A diary, to confirm each one, and to add those who phone |
| [`services`](#services) | What the business does, or the classes and camps it runs: prices, days, whether there's room | A list to edit, in groups |
| [`events`](#events) | What's on, and signing up until it's full | Each event's guest list |
| [`blog`](#blog) | Posts by topic, with a feed; optionally an archive by month | Writing, reviewing, scheduling, older versions ([guide](BLOG.md)) |
| [`gallery`](#gallery) | A page of photos, with the best ones on the home page | Uploading, captions, order |
| [`reviews`](#reviews) | What customers say, and a form to say it | Reading each one before it goes up, and answering it |
| [`enquiries`](#enquiries) | A contact form, and optionally one to ask for a price | One inbox for both |
| [`forms`](#forms) | Any form the owner writes: joining, volunteering, a special request | Writing it with a preview beside it, and one place for the answers |
| [`channels`](#channels) | What's posted on Telegram and YouTube: classes, videos, photos, files, live sessions | Nothing to do once a channel is connected ([guide](CHANNELS.md)) |
| [`giving`](#giving) | A page to support the place: amounts, goals, bank details to copy, other ways to help | The page, and how far along each goal is |
| [`sharing`](#sharing) | Flyers and cards to send to a friend or print | The flyers, and how often each was passed on |
| [`loyalty`](#loyalty) | A stamp card on their phone | Finding a card by its code or a phone number, stamping it, giving the reward |
| [`jobs`](#jobs) | Open jobs, and a form to apply | The jobs, and who applied |
| [`newsletter`](#newsletter) | A place to leave an email, on every page | The list, to download |
| [`insights`](#insights) | Nothing: no cookie and no banner | How many people come, what they look at and where they found the site |

`ordering` needs `catalog`. Every other feature works alone, and does more next to its neighbours: people choose a service when they book or fill in a form, orders and bookings share the kitchen's board, and the home page shows a little of everything.

Nearly all of them can also be a [section](WEBSITE.md#sections) of any page the owner writes. So a page about volunteering can have its form on it, and a page to support the place can have its flyers, without either being made for the other.

## Choosing features

**In a site's config**, `everyFeature()` from `tueely/features` gives the site all of them:

| | |
| --- | --- |
| `on` | The ones that are on to begin with, in the order of the menu. What they need comes along. Without it, all of them are on. The others wait on the Features page, switched off. |
| `catalog`, `ordering`, `enquiries` | Those three have options, described [below](#each-feature): `{ ordering: { delivery: true } }` |

What the owner switches on or off later counts from then on, whatever `on` says.

A feature that's off has no pages, no links and no place in the admin, but its tables are there. So switching it on takes a press and no deploy. Its addresses belong to it either way: with `jobs` off, the owner can't write a page called `/jobs`.

A site that should never have more than a few can list just those, and only they end up in its Worker: `modules: [catalog({ pages: true }), blog(), website()]`, each from its own entry such as `tueely/catalog`.

**Anywhere else** that lets someone choose (a sign-up form, an account page, a script that sets a site up), there's the list itself:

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

## What things are called

A school sells books, a restaurant has dishes, a workshop takes appointments. Say it once:

```ts
// tueely.config.ts
names: {
  "catalog.item": ["book", "books"],
  "events.event": ["open day", "open days"],
},
```

One and many, as they're written in the middle of a sentence. Every page, button, message, email and part of the admin that mentions one follows: "Add a book", "3 books", "Search the books". So does [Find a page](ADMIN.md#finding-the-way-around), which goes on finding things by their usual names too.

| Name | To begin with | `restaurant()` | `retail()` | `school()` | `appointments()` |
| --- | --- | --- | --- | --- | --- |
| `catalog.item` | item | dish | product | product | product |
| `catalog.category` | category | section | department | range | range |
| `services.service` | service | | | program | |
| `bookings.booking` | booking | reservation | | visit | appointment |
| `events.event` | event | | | | |
| `reviews.review` | review | | | | |

A name changes the word. It doesn't change a page's own title or its address:

```ts
vocabulary: { "catalog.title": "Our books" }, // any other text, by its key
paths: { "catalog.index": "books" },          // the address of a page, by its id
```

The keys and ids are in each module's own file: [`src/modules/catalog/index.ts`](../packages/tueely/src/modules/catalog/index.ts) has the catalog's. A key or an id that no feature has does nothing, and the `tueely` command points it out each time it runs, so a typing mistake shows at once.

**Prices.** A site where nothing has a price says so with `settings: { "catalog.showPrices": false }`. Then neither the pages nor the admin have any: no price to fill in for an item, and none in its lists. Ordering needs prices, so it brings them back.

## Switching a feature off

There are two ways, for two people:

| | Who | What happens |
| --- | --- | --- |
| On the admin's **Features** page | The owner | At once, without a deploy. Its pages answer "not found", and its links, buttons, settings and admin pages go. Whatever needs it goes too. |
| By taking it out of the config's `on` | A developer | On a new site it starts off. On one that's running, what the owner chose stays. |
| By not listing it at all: `modules: [blog(), website()]` | A developer | With the next deploy. The same as switching it off, and its code is no longer in the Worker. |

Either way its tables stay, so nothing is lost and switching it back on brings everything back.

When the owner switches one off, links they wrote to its pages go too: "book a table" in an answer stays as words, and a photo that led there stays as a photo. With `website` off, the site's own address opens the first page of its menu.

## Each feature

Pages are at the addresses below unless a preset or the config's `paths` moves them. Settings are on the admin's Settings page.

### website

The parts of a site that aren't about one feature. The home page shows a section from every other feature that's on and has something to show, in the order the owner likes. [WEBSITE.md](WEBSITE.md) has the details.

- **Pages:** `/`, `/visit`, `/faq`, and `/<name>` for each page the owner writes: about us, privacy, how we source our coffee.
- **Sections:** the home page and any other page are put together from them: tiles, steps, photos, a video, a form, the next events. [All of them](WEBSITE.md#sections)
- **People:** each with a photo or without, and in teams when there are several. A long text about someone shows how it begins, and opens to the rest.
- **A help button** in the corner of every page, off to begin with. [What it does](WEBSITE.md#the-help-button)
- **A site's own pages win:** in a site with [an app folder of its own](OWN-APP.md), a `route("about", ...)` listed before the package's shows instead.
- **Tables:** `website_pages`, `website_faqs`, `website_people`.

### catalog

```ts
catalog({ stock: true, barcodes: true, pages: true });
```

| Option | What it adds |
| --- | --- |
| `stock` | Counts per item, with a stock page: deliveries in, counts, write-offs, and what's running low |
| `barcodes` | A barcode on each item, for scanning at the till |
| `pages` | A page for each category and item, for a shop with many products. An item can name up to eight other shops that sell it, with links. |

- **Pages:** `/catalog`, and with `pages`, `/catalog/<category>` and `/item/<item>`.
- **Settings:** cards with photos, covers that are never cropped (for books and posters), or a list; a bar of category links that stays at the top; a search box; whether to show prices and sold-out items.
- **Tables:** `catalog_categories`, `catalog_items`, `catalog_option_groups`, `catalog_options`, `catalog_stock_movements`.

### ordering

```ts
ordering({ delivery: true, shipping: true, till: true });
```

| Option | What it adds |
| --- | --- |
| `delivery` | Delivery with a fee by distance, and a page for drivers |
| `shipping` | Sending orders by post or courier: a price for each place, a packing slip, and a link to follow the parcel |
| `till` | A till for sales over the counter, with receipts, refunds and the cash-up |

[ORDERING.md](ORDERING.md) covers it all: payment, timing, stock, delivery, shipping and the till.

- **Pages:** `/checkout`, `/order/<token>`, `/my-orders`, `/receipt/<token>`.
- **Tables:** `ordering_orders`, `ordering_order_lines`, `ordering_events`, `ordering_payments`, `ordering_approvals`, `ordering_guest_orders`, `ordering_stripe_events`, `ordering_geocode_cache`.

### bookings

A request, not an instant booking: someone reads it and calls or writes back. The times offered follow the opening hours, special days included. With [email](EMAIL.md) set up, staff hear about each request, and the person can get an answer when it's confirmed or turned down.

- **Pages:** `/book`.
- **Settings:** whether bookings are open, whether to ask how many people, the most in a group, how far ahead, how much notice, the last booking before closing, and the minutes between times.
- **With `services`:** people say which one it's for. A service's own page has the button.
- **Tables:** `bookings_requests`.

### services

Haircuts, repairs, private hire, and just as well classes, courses and camps. A price can be fixed, "from", free, or for an hour, a person, a session, a day, a week, a month, a term or a year. "Ask us" leads to the quote form when there is one. Other prices go beside it: registration, books, a second child.

What's on at set times can also have:

- **its days and times**, one line for each: "Tuesday, 5 to 6, Level 2". A class that's on several times a day is said once, "Monday and Wednesday, 4:00, 5:00 or 7:00 p.m.", with each hour on its own page. Once two or more have some, the page shows the whole week too. Between two terms, that's the week the next one starts;
- **a first and a last day**, for a camp or a course. After the last one nobody can sign up any more;
- **who it's for**, such as "Ages 5 to 12", and **whether there's room**: places available, a few left, a waiting list, full.

Its button books it, opens one of the site's [forms](#forms) with that one already chosen, or leads anywhere else. One that people can book as well then has both on its page: "Register", and "Come and try it".

- **Pages:** `/services` and `/services/<service>`.
- **Settings:** like a price list, or as cards with photos; and whether to show the week.
- **Tables:** `services_groups`, `services_items`.

### events

Each event says how people get in: sign up on its own page until it's full, buy a ticket somewhere else, or just turn up. A cancelled event keeps its page and says so.

- **Pages:** `/events`, `/events/<event>`, and a calendar file for each.
- **In the admin:** a copy of an event for a week later, the guest list with who came, and a spreadsheet of it. Cancelling an event tells nobody by itself: the page lists who to call.
- **Tables:** `events_events`, `events_guests`.

### blog

Posts with photos, topics, drafts, review, scheduling and older versions, for people with different levels of access. [BLOG.md](BLOG.md) is about using it.

- **Pages:** `/blog`, `/blog/topic/<topic>`, `/blog/archive/<year or month>`, `/blog/<post>`, and a feed at `/blog/feed.xml`.
- **Settings:** one of three ways to list posts, posts on a page, whether to show who wrote them, and whether to show the archive.
- **Tables:** `blog_posts`, `blog_topics`, `blog_post_topics`, `blog_versions`.

### gallery

Each photo opens larger, with the next one an arrow key or a swipe away.

- **Pages:** `/gallery`.
- **For a page of the site's own:** `PhotoGrid`, `PhotoAccordion` and `Showcase`, from `tueely/gallery/ui`.
- **Tables:** `gallery_photos`.

### reviews

Someone reads each review before it goes up. Nobody can change what it says, and the business can answer under it. Good ones said elsewhere can be added, with where they're from. One without stars or a day is a testimonial, and shows as what was said. There's no average and no star rating for search engines: a business can't fairly mark itself, and Google ignores it when it does.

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

### forms

A contact form asks for a name and a message. This is for everything longer: registering for a class, volunteering, ordering a wedding cake, saying how it went. The owner writes the questions in the admin, with the form beside them as it will look. Nobody has to start from an empty one: there's one for joining, for volunteering, for feedback and for a special request.

![Writing a form: its name and questions on the left, and the form as people will see it on the right](images/form.webp)

- **Questions** can be a name, an email, a phone number, an address, a short or a long answer, a number, a date, one or several from a list, one of the site's services, a box to agree to something, or a file. Headings split a long form into parts, and two short questions can share a line.
- **Files:** a PDF, a Word document or a photo, up to 10 MB with an [R2 bucket](ADMIN.md#photos-and-other-files) and 1.5 MB without. Only people who may read answers can open them.
- **Private questions,** for health or money: their answers are left out of every email.
- **A long form isn't lost.** What someone types stays in their browser until they send it, except in private questions, so they can come back to it.
- **Answers** come to one page, each with a status and a note for staff, and as a spreadsheet for each form. They can also go out as an [email](EMAIL.md), to addresses of the form's own. A form can delete them after a few months or years.
- **Where it shows:** on a page of its own, linked from the menu, the foot of the page or nowhere; as a [section](WEBSITE.md#sections) of any other page; and from a service's button, with that service already chosen.
- **Pages:** `/forms/<form>`.
- **Permissions:** managers write forms and read what comes in. Editors only write them.
- **Tables:** `forms_forms`, `forms_answers`.

### channels

A place that posts on Telegram or YouTube has it all on its own site without doing anything twice: every photo, video, recording, file and note, and the live sessions. Each channel gets a page where people can read, watch, listen and search, by topic or by kind. Lessons of the same class are put together in a playlist, by what they're called. A recording keeps playing while they look around, and the next time it carries on where they stopped. When someone is live every week, a page says when and where to join, from the program they post. The quotes or reminders a group sends each day are on cards, with one for today on top, and each can be saved as a picture in the site's own look. Posts on Instagram, Facebook, TikTok, X and LinkedIn, and files on Google Drive, are added by their address. [CHANNELS.md](CHANNELS.md) has how to connect one, and what comes from where.

- **Pages:** `/channels`, `/channels/<channel>`, `/channels/<channel>/<post>`, a podcast feed at `/channels/<channel>/feed.xml`, and, once there's something on them, [`/live`](CHANNELS.md#when-its-live) and [`/quotes`](CHANNELS.md#quotes-and-reminders) with `/quotes/<quote>`. A school's are at `/classes` and `/reminders`, and a restaurant's at `/kitchen` and `/chalkboard`.
- **Needs:** for Telegram, a bot of the site's own, which is free. No storage: what's on Telegram and YouTube stays there.
- **Tables:** `channels_pages`, `channels_sources`, `channels_posts`, `channels_files`, `channels_listed`, `channels_notes`, `channels_times`.

### giving

A page that asks for support, for a charity, a school or a club, or a business with a cause. Money never passes through the site: the buttons lead to the owner's own payment page.

- **Amounts**, each with what it does: "$25, books for a term". With a PayPal.Me address or a Stripe payment link, the amount goes along by itself. A page without any lists every way to give side by side, payment pages too.
- **Other ways:** a bank transfer, a cheque, cash or anything else, with the details people need to copy, one press each.
- **Goals:** what it's for, how much there is so far, and a last day. The owner changes the amount as it comes in.
- **Help without money:** volunteering, passing on a flyer, things to bring, each with a link.
- **Pages:** `/support-us`.
- **Tables:** `giving_page`.

### sharing

Things people can pass on: a flyer for the open day, a poster, a gift card's picture. Each has its own page, so a link to it arrives in a chat with the picture showing. From there someone can send the picture itself, with a few words the owner wrote; copy the link; save it; or print it, from a sharper PDF when there is one. One with a last day comes down by itself.

- **Pages:** `/share` and `/share/<flyer>`.
- **On other pages:** as a [section](WEBSITE.md#sections), on the page to support the place for example.
- **Tables:** `sharing_items`.

### loyalty

A customer makes a card with their name and phone number, and shows its six letters at the counter. Staff find it, stamp it, and give the reward when it's full. A full card starts a new one. There's no app and no password. The card stays on the phone it was made on, and opens on another with the number and the code. Whoever lost the code asks at the counter, where staff can find a card by name or number.

- **Pages:** `/rewards`, and `/rewards/card/<token>` for each card.
- **Settings:** stamps to a reward, what the reward is, what earns a stamp, and the small print. The home page only promises a reward once the owner has said what it is.
- **Tables:** `loyalty_cards`, `loyalty_events`.

### jobs

Each open job tells search engines about itself, so it turns up in job searches. With nothing open, people can still leave a letter, unless the owner switches that off. With the setting **Let people attach a CV** they can send one along, which only people who may read applications can open.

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

**Pictures and short addresses.** A post, an event, a program or a dish can be saved as a picture in the site's own look, to post or to print, with an address on it that's short enough to type. [PICTURES.md](PICTURES.md)

The tables behind settings, the admin and sign-in: `core_settings` (what the owner changed), `core_staff`, `core_sessions`, `core_access_requests` and `core_rate_events` (the team, who is signed in, who asked to be let in, and sign-ins that didn't work), `core_activity` (who changed what), `core_editing` (who has what open right now), `core_mail` (the emails of the last 30 days), `core_short_addresses` (`example.com/winter`), and `core_media` and `core_files` (uploaded photos and other files; with an R2 bucket, the files themselves are there).

Money is stored in the smallest unit of the site's currency: `1295` is $12.95.

## Not in the package

What one business does its own way is built in that site: a module of its own, or a page in [an app folder of its own](OWN-APP.md) ([how](ARCHITECTURE.md#customising-a-client-the-rungs)). What every business could use is a feature here. [ARCHITECTURE.md](ARCHITECTURE.md#where-module-lines-go) has the questions that decide which it is.

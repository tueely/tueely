# What it costs, and what keeps it there

Everything runs on one Cloudflare account, for all your businesses together. This page has what's paid for, how much of it a site uses, and what stops it from running away.

**In short:** the Workers Paid plan is $5 a month for the account, not per site. It's enough for about a million pages opened a month, over all your sites. After that, another million costs about a dollar or two.

Prices are Cloudflare's, as of December 2026. Look them up before you count on them: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/), [email](https://developers.cloudflare.com/email-service/platform/pricing/).

## Where things are

| What | Where | Metered by |
| --- | --- | --- |
| The code, styles, typefaces, and everything in `public/` | Files that Cloudflare hands out by itself, near the visitor | Nothing. They're free, however many. |
| Pages | The Worker makes each one when it's asked for | Requests, and computing time |
| Words, prices, orders, messages, settings, the team | The site's D1 database | Rows read, rows written, and size |
| Photos and files put up in the admin, and what people attach | The site's R2 bucket. The database only has each one's name, kind and size. | Size, writes and reads. Sending them to visitors is free. |
| Posts from Telegram, YouTube and other services | There. The database has the words, and where the rest is. | Nothing of yours, besides the request that passes a file on |
| Pictures of posts | Nowhere: the visitor's browser [draws them](PICTURES.md) | Nothing |

There's no other way to the database or the bucket than through the Worker. So whatever holds the Worker back holds the rest back too.

## What's included, and what a site uses

Measured on a site with 500 pages, 440 posts and recordings, and everything on its home page:

| | Included each month | One page opened | So it's enough for |
| --- | --- | --- | --- |
| Requests to the Worker | 10 million | 2, and one more for each uploaded photo that visitor hasn't seen | 1 to 4 million pages |
| Computing time | 30 million ms | 7 ms on a laptop. Count on 20 at Cloudflare. | 1.5 million pages |
| Rows read | 25 billion | 950 on average, and 6,300 on that home page | 4 to 26 million pages |
| Rows written | 50 million | 1, for the visit | 50 million pages |
| The databases, all together | 5 GB | That site's is 1.2 MB | Thousands of sites like it |
| The buckets, all together | 10 GB | A photo is about 0.3 MB | 30,000 photos |
| Emails | 3,000 | None | [See below](#email) |

A visit to five pages asks the Worker for 11 things, and gets 82 files that don't count.

Beyond that:

| | Price |
| --- | --- |
| A million more requests | $0.30 |
| A million ms more of computing | $0.02 |
| A billion more rows read | $1.00 |
| A million more rows written | $1.00 |
| Another GB in a database, for a month | $0.75 |
| Another GB in a bucket, for a month | $0.0185 |
| A million more reads from a bucket | $0.36 |
| A thousand more emails | $0.35 |

That's why photos are in a bucket: a GB of them costs 40 times as much in a database, which also can't take one over 2 MB or grow past 10 GB.

### Why not the free plan

It has 100,000 requests a day, but only 10 ms of computing for each, and a page can take longer than that. It only sends email to addresses you've confirmed yourself, and has 10 databases, which is five businesses with two sites each. When you move an account to the paid plan, deploy its sites again: [a Worker keeps the limit it was put online with](https://developers.cloudflare.com/workers/platform/limits/#cpu-time).

## What keeps it there

### Switch these on once, for the account

1. **A spending limit.** In Cloudflare's dashboard, under **Billing**, then **Spend Management**, [limit what Workers may cost](https://developers.cloudflare.com/workers/platform/spend-management/) beyond the plan. $5 is a good start. When it's reached, Cloudflare answers visitors with an error until you raise it or the month is over. **It stops every site on the account**, so it's for emergencies, and not a budget.
2. **A budget alert.** Under **Billing**, then **Billable Usage**, [have an email sent](https://developers.cloudflare.com/billing/manage/budget-alerts/) at $2. That one counts everything, also databases and buckets, and stops nothing.
3. **A rate limit for each domain.** The free plan of a domain has [one rule](https://developers.cloudflare.com/waf/rate-limiting-rules/). Block an address that asks for more than 100 things in 10 seconds.

The spending limit covers requests and computing time. Rows, files and emails have no limit at Cloudflare, so the package has its own.

### In the package

| What could run away | What stops it |
| --- | --- |
| Someone sends form after form | So many an hour from one address: 30 forms, 12 bookings, 12 messages, 6 applications, 4 reviews. More gets a friendly no. |
| Someone fills the bucket | A file someone attaches is 10 MB at most, and all of them together 1 GB a day. A test site that's open to anyone takes 1 GB in all. |
| Email goes out in a loop | 400 a day from one site, and 5 a day to one address |
| Files nobody uses pile up | Those that nothing on the site uses are deleted after two days |
| Tables grow forever | Counts of visits go after 800 days, the list of emails after 30, what's kept to count tries after 2, and older versions of a post beyond 40 |
| A page asks for everything there is | Lists have a page size or a most, and the longest ones load as people scroll |
| Robots count as visitors | They're left out of the visits, so they write nothing |
| Another service is asked again and again | YouTube every 10 minutes at most, and only while someone's looking. An address is looked up once in 60 days. A file from Telegram stays in Cloudflare's cache for a day. |
| Another service takes long to answer | Waiting is free: only computing is counted |
| Memory | A Worker has 128 MB. What staff put up goes through in parts of 8 MB, and is never held whole. An attachment is 10 MB at most. |

Nothing runs on a timer. A site nobody opens costs nothing.

### If somebody tries

Say a script opens that heavy home page day and night, from too many addresses for the rate limit. With a spending limit of $5 it's stopped after about 12 million pages. The bill is then $5 for the plan, $5 for the Worker and about $53 for rows read. Without the limit, 100 million pages would cost about $730. Most of that is rows read: $610 on the heaviest page, and $70 on an average one.

### Email

3,000 a month are included for the whole account. With several businesses that send a confirmation for every order, this is the first of these you'll go over. At its most, one site sends 12,000 a month, which is $3.15 more. New accounts can also [send only so many a day](https://developers.cloudflare.com/email-service/platform/limits/) at first.

## What keeps it quick

A page is made in 7 ms. What takes time is distance: the page asks the database a few things one after another, and each time waits for the way there and back.

| | What's done about it |
| --- | --- |
| The way there | `tueely deploy` makes the database and the bucket in the part of the world the business is in, by its `timezone`. **They can't be moved later**, and without that they'd be near whoever ran the first deploy. |
| How often | What can be asked at the same time is. Most pages wait 2 or 3 times, a home page with everything on it 3 to 7, and a recording in a playlist up to 9. |
| Visitors far away | The Worker runs [near the database](https://developers.cloudflare.com/workers/configuration/placement/) instead of near the visitor when Cloudflare finds that quicker. |
| Everything besides the page | Styles, code and typefaces come from near the visitor, and stay in the browser for a year: they have another name as soon as they change. Photos put up in the admin stay there too. |
| Counting a visit | After the visitor has the page |

The way to a database in the same part of the world and back takes roughly 10 to 30 ms, and to one on another continent 100 to 250. That's the difference between a page that takes a tenth of a second to begin and one that takes a whole one.

**Pages aren't cached.** Each one is made when it's asked for, so what the owner saves is on the site at once.

## Finding out what a site uses

```bash
pnpm tueely wrangler d1 info DB --prod            # the size of its database, and rows read and written in a day
pnpm tueely wrangler deployments status --prod    # which version of the package it's on, and since when
pnpm tueely wrangler tail --prod                  # every request, as it comes in
```

In Cloudflare's dashboard, **Billable Usage** has the whole account, and each Worker's **Metrics** page has its requests, computing time and errors.

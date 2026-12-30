# Taking orders: ordering, delivery, shipping and the till

The `ordering` module turns the catalog into a shop: an Add button on every item, a cart, checkout, and the customer's own page following the order. Staff get an order board, the order history and sales figures. Three options add delivery, sending orders by post or courier, and a till.

```ts
// tueely.config.ts
import { everyFeature } from "tueely/features";

export default defineConfig({
  // …
  admin: true, // staff need it to see the orders
  modules: everyFeature({
    on: ["catalog", "ordering", "website"],
    ordering: { delivery: true, shipping: true, till: true },
  }),
});
```

| Page | Who | What |
| --- | --- | --- |
| `/checkout` | Customers | The cart, pickup, delivery or shipping, as soon as possible or a time, a tip, and payment |
| `/order/:token` | Customers | Their order as it's made, without an account: the link is the key |
| `/my-orders` | Customers | Orders placed from this browser |
| `/receipt/:token` | Customers | A printable receipt: what was sold, the totals, and how it was paid |
| `/admin/orders` | Staff | The order board: new, being made, ready, done. It checks for new orders every 15 seconds and can chime. |
| `/admin/orders/:id` | Staff | One order: its lines, its history, cancelling it, and refunds |
| `/admin/order-history` | Managers | Every order, online and at the till, with search and a spreadsheet download |
| `/admin/sales` | Managers | Sales by day, the best sellers, the busiest hours, and the day's cash-up |
| `/admin/delivery` | Managers | With `delivery`: where deliveries start from, and a test of the fee for an address |
| `/admin/shipping` | Managers | With `shipping`: what sending an order costs, by place, and what can go |
| `/admin/orders/:id/slip` | Staff | With `shipping`: a packing slip to print, with the address and what goes in |
| `/admin/approvals` | Managers | With `till`: discounts and refunds that someone at the till asks for |
| `/driver` | Drivers | With `delivery`: today's deliveries, with directions and a call button |
| `/till` | Staff | With `till`: sales over the counter, collecting orders paid in store, and refunds |

## Payment

Customers pay online by card through Stripe Checkout, or in person: when they collect, or to the driver. Each can be switched off in the settings. Paying online stays off until the site has a Stripe key, whatever the setting says.

| Secret | What |
| --- | --- |
| `STRIPE_SECRET_KEY` | A secret key (`sk_live_…`) or a restricted key (`rk_live_…`) from the Stripe dashboard. With a test key (`sk_test_…`), every card order is marked as a test. |
| `STRIPE_WEBHOOK_SECRET` | The webhook's signing secret (`whsec_…`) |

The [test site and the real site](DEV-AND-PROD.md) each have their own two. The test site takes only Stripe's **test** keys, so nobody can pay there by accident: with a live key, it's as if there were none. To try a payment on it, use one of [Stripe's test cards](https://docs.stripe.com/testing).

```bash
tueely wrangler secret put STRIPE_SECRET_KEY          # sk_test_…
tueely wrangler secret put STRIPE_WEBHOOK_SECRET

tueely wrangler secret put STRIPE_SECRET_KEY --prod   # sk_live_…
tueely wrangler secret put STRIPE_WEBHOOK_SECRET --prod
```

In the Stripe dashboard, add a webhook endpoint at `https://<the site>/api/stripe/webhook`: in test mode for the test site, in live mode for the real one. Both send these events:

- `checkout.session.completed` and `checkout.session.async_payment_succeeded`: the order was paid, and goes on the board;
- `checkout.session.expired` and `checkout.session.async_payment_failed`: it wasn't, so the order closes and its stock goes back;
- `charge.refunded`: a refund made in Stripe's dashboard is recorded on the order too.

The order page also asks Stripe whether the order was paid when the customer comes back from paying, so an order isn't lost if a webhook is late. A payment Stripe reports for an order that had already closed is written in the activity log, for someone to refund.

A checkout left unpaid closes when Stripe's page expires, after 30 minutes, and the order's stock goes back. If Stripe's webhook doesn't arrive, the site asks Stripe itself: while the order board or checkout is in use, it checks every few minutes for card orders still unpaid after 45 minutes.

Refunds by card are sent to Stripe from the order's page in the admin. Cash refunds are recorded there or at the till.

### Emails

On a site that [sends email](EMAIL.md), staff get a notice of each order. The customer can get one too, with what they ordered and a link to follow it, and another when it's sent. The owner switches those on, and writes what they say, on the Email page.

### Practice orders

Orders placed under a name starting with "Test", and every card order made with a Stripe test key, are marked as tests. They show on the board like any order, so staff can practise, but they're left out of the sales figures, and the order history can delete them all at once.

## Timing

An order placed for as soon as possible is promised for now plus the preparation time, plus any busy time staff add from the board. Customers can also pick a time, every 15 minutes, up to three days ahead. All of it follows the opening hours on the admin's hours page, special days included, and orders stop 15 minutes before closing. Each of those numbers is a setting.

A category can have times of its own (lunch, 11:00 to 15:00, set on the category in the admin). Its items can then only be ordered for a time inside them.

## Stock

With `catalog({ stock: true })`, items with a stock count can't be ordered past it. The stock is taken when the order is placed, so two customers can't both buy the last one, and put back if the order is cancelled or never paid. A till sale takes the stock even past zero: the goods are already in the customer's hand.

## Delivery

With `ordering({ delivery: true })`, the owner switches delivery on in the settings and sets where deliveries start from on the delivery page. The page finds the site's address on the map, and the owner can correct it.

The fee is a base fee covering the first kilometres, then a fee for each kilometre started after them, measured in a straight line from the store. It can be free over an amount, and deliveries stop at a radius. The time a delivery is promised adds the handover to the driver and minutes per kilometre.

Customers' addresses are found on the map with OpenStreetMap's Nominatim, which is free for light use, or with Google's Geocoding API when the site has `GOOGLE_MAPS_API_KEY`. Each address is looked up once and remembered for 60 days. Nominatim asks every app to say who it is, so requests carry `tueely (+<the site's address>)`, or `GEOCODER_USER_AGENT` when it's set. A site with many deliveries a day should use Google, as [Nominatim's usage policy](https://operations.osmfoundation.org/policies/nominatim/) asks.

### When somebody else brings it

If a courier or a delivery company takes a delivery, paste its link on the order's page, under "Someone else is bringing it". The customer's own page then has a button to watch it. Prices still come from the settings above: the site doesn't ask those companies for theirs.

## Shipping

With `ordering({ shipping: true })`, the owner switches it on under Shipping in the admin. Checkout then offers it beside pickup and asks for an address, and people see the prices for that address at once.

- **Prices** are the owner's own, by place: all of Canada, only Ontario and Quebec, the United States, everywhere else. A province's price counts before its country's, and a country's before everywhere else's. There can be several for one place, such as Standard and Express, each with how long it takes. A price can grow with each thing after the first, and be free from an amount.
- **What can go:** everything, or only the items the owner chooses, such as books and jars but not soup. Someone with something else in their order is told which thing has to be collected.
- **Sales tax** can differ by place, and be charged on the shipping or not.
- **Payment** is by card only, before anything leaves. So shipping needs [Stripe](#payment), and checkout doesn't offer it without.

A parcel goes over the same board as every other order. Its page has the address to copy, a packing slip to print, and who's carrying it. With a tracking number, Canada Post, Purolator, UPS, FedEx, USPS, Royal Mail and Australia Post get a link by themselves; for another carrier, paste theirs. "Mark as sent" puts it on the customer's page, and in an email when those are on.

The site doesn't buy labels or ask carriers for their prices: staff do that where they do now, at the counter or on the carrier's website.

## The till

With `ordering({ till: true })`, staff with the till permission open `/till` on a tablet or a computer at the counter. Whoever is at it signs in with their own Google account, as everywhere in the admin, so each sale has the name of who made it.

- **Sell:** tap items, or search and scan barcodes and codes, add a line typed in, take a discount, and take payment by cash (with change), card or mobile money, or a mix. Each sale gets a receipt number and a printable receipt. A sale is recorded once even if the network makes the till send it twice.
- **Collect:** online orders to be paid in store, ready ones first. Taking the payment completes the order.
- **Refund:** part or all of a sale, with the items back in stock if they can be sold again.

Someone who may not give a discount or a refund presses **Ask a manager**. It shows up at once on the manager's own phone, in the admin under **Approvals**, with the amount and what it's for. They allow it or not, and the till goes on. An answer counts once, for that sale and no more than that amount, and for half an hour. The activity log records who asked and who allowed it. Nobody types anything secret on a till that everyone uses.

The receipt's header and footer, and what mobile money is called, are settings.

## Limits

From one address, checkout takes 20 orders an hour, and the cart looks up 60 delivery addresses every 15 minutes. One order has at most 50 lines.

/**
 * Six weeks of the sample restaurant being open: orders, bookings,
 * messages, reviews and everyone who signed up for something. It's what
 * makes the admin look like a business and not an empty form.
 */
import { weekdayIndex } from "../core/index.js";
import type { SampleClock } from "./clock.js";
import { code, codes, INES, JULES, KIT, person, PEOPLE_COUNT, pick, someone, TOMAS, WREN } from "./people.js";
import { DISHES } from "./restaurant-catalog.js";
import { numbered, type SampleRow, type SampleTable } from "./sql.js";

const WEEKS = 6;
/** Orders on an ordinary Monday, Tuesday and so on. */
const BUSY = [9, 11, 12, 15, 24, 27, 19];
const TAX = 0.13;
const STREETS = ["Lantern Street", "Alder Avenue", "Quarry Road", "Mill Lane", "Harbord Row", "Clement Street", "Tannery Way", "Orchard Crescent"];
const NOTES = ["Extra napkins, please.", "Ring twice, the bell is shy.", "No onions on anything.", "It's a birthday. Could you write Happy 7th on the box?", "Leave it with the front desk.", "Well done on the crust, please."];

export function restaurantOrders(clock: SampleClock): SampleTable[] {
  const orders: SampleRow[] = [];
  const lines: Array<Record<string, string | number | null>> = [];
  const events: SampleRow[] = [];
  const payments: SampleRow[] = [];
  const orderCode = codes(clock, 4);
  let receipt = 1000;

  const add = (index: number, createdAt: string, state: { readonly status: string; readonly channel?: "online" | "counter"; readonly fulfillment?: "pickup" | "delivery"; readonly scheduledFor?: string; readonly promisedAt?: string; readonly history?: readonly (readonly [string, number])[] }) => {
    const channel = state.channel ?? pick(clock, [["online", 6], ["counter", 4]] as const);
    const fulfillment = channel === "counter" ? "counter" : (state.fulfillment ?? pick(clock, [["pickup", 6], ["delivery", 4]] as const));
    const who = channel === "counter" ? null : someone(clock);
    const id = `order-${index}`;

    const count = pick(clock, [[1, 3], [2, 5], [3, 4], [4, 2]] as const);
    const chosen = new Set<(typeof DISHES)[number]>();
    while (chosen.size < count) chosen.add(pick(clock, DISHES.map((dish) => [dish, dish.popular] as const)));
    let subtotal = 0;
    for (const [position, dish] of [...chosen].entries()) {
      const options = dish.choices.flatMap((choice) => {
        if (choice.min === 0 && clock.random() > 0.25) return [];
        const option = choice.min > 0 && clock.random() < 0.7 ? choice.options[0] : choice.options[Math.floor(clock.random() * choice.options.length)];
        return option ? [{ group: choice.name, name: option[0], priceMinor: option[1] }] : [];
      });
      const unit = dish.price + options.reduce((sum, option) => sum + option.priceMinor, 0);
      const quantity = pick(clock, [[1, 7], [2, 3], [3, 0.6]] as const);
      subtotal += unit * quantity;
      lines.push({ id: `${id}-${position + 1}`, order_id: id, item_id: dish.id, name: dish.name, options: options.length > 0 ? JSON.stringify(options) : null, unit_price_minor: unit, quantity, line_total_minor: unit * quantity, cost_minor: dish.cost, position });
    }

    const delivery = fulfillment === "delivery" ? 399 + 100 * Math.floor(clock.random() * 4) : 0;
    const tax = Math.round(subtotal * TAX);
    const tip = channel === "online" && clock.random() < 0.55 ? Math.round((subtotal * pick(clock, [[10, 2], [15, 5], [20, 2]] as const)) / 100) : 0;
    const total = subtotal + delivery + tax + tip;
    const isDone = state.status === "completed";
    const inStore = channel === "online" && clock.random() < 0.3;
    const isPaid = isDone || (channel === "online" && !inStore && state.status !== "cancelled");
    const paidAt = isDone ? new Date(Date.parse(createdAt) + (inStore ? 28 : 1) * 60_000).toISOString() : createdAt;
    const street = STREETS[Math.floor(clock.random() * STREETS.length)]!;
    const staff = channel === "counter" ? pick(clock, [[WREN, 5], [KIT, 3], [TOMAS, 1]] as const) : null;
    // Now and then something comes back: one of the first thing on the order, with its tax.
    const returned = isDone && index % 71 === 0 ? lines.find((line) => line.id === `${id}-1`) : undefined;
    const refunded = returned ? Math.round(Number(returned.unit_price_minor) * (1 + TAX)) : 0;
    if (returned) returned.refunded_quantity = 1;
    orders.push({
      id,
      code: `A-${orderCode()}`,
      token: `sample-${code(clock, 24)}`,
      channel,
      status: state.status,
      fulfillment,
      customer_name: who?.name ?? "",
      customer_phone: who?.phone ?? null,
      customer_email: who && clock.random() < 0.6 ? who.email : null,
      notes: channel === "online" && clock.random() < 0.14 ? NOTES[Math.floor(clock.random() * NOTES.length)]! : null,
      scheduled_for: state.scheduledFor ?? null,
      promised_at: state.promisedAt ?? (channel === "online" ? new Date(Date.parse(createdAt) + (fulfillment === "delivery" ? 50 : 25) * 60_000).toISOString() : null),
      address: fulfillment === "delivery" ? `${12 + Math.floor(clock.random() * 180)} ${street}, Toronto` : null,
      address_details: fulfillment === "delivery" && clock.random() < 0.4 ? `Unit ${2 + Math.floor(clock.random() * 30)}` : null,
      distance_km: fulfillment === "delivery" ? Math.round((1 + clock.random() * 5) * 10) / 10 : null,
      subtotal_minor: subtotal,
      delivery_minor: delivery,
      tax_minor: tax,
      tip_minor: tip,
      total_minor: total,
      paid_minor: isPaid ? total : 0,
      refunded_minor: refunded,
      payment_method: channel === "counter" ? "counter" : inStore ? "in_store" : "card",
      receipt_no: channel === "counter" ? ++receipt : null,
      staff_label: staff,
      cancel_reason: state.status === "cancelled" ? "Changed their mind" : null,
      created_at: createdAt,
      updated_at: createdAt,
      paid_at: isPaid ? paidAt : null,
      completed_at: isDone ? new Date(Date.parse(createdAt) + (channel === "counter" ? 0 : fulfillment === "delivery" ? 47 : 26) * 60_000).toISOString() : null,
      cancelled_at: state.status === "cancelled" ? createdAt : null,
    });
    if (isPaid) {
      const method = channel === "counter" ? pick(clock, [["card", 7], ["cash", 3]] as const) : inStore ? "in_store" : "online";
      const tendered = method === "cash" ? Math.ceil(total / 1000) * 1000 : null;
      payments.push({ id: `${id}-payment`, order_id: id, kind: "payment", method, amount_minor: total, tendered_minor: tendered, change_minor: tendered === null ? null : tendered - total, staff_label: staff, created_at: paidAt });
      if (refunded > 0) payments.push({ id: `${id}-refund`, order_id: id, kind: "refund", method: method === "in_store" ? "cash" : method, amount_minor: refunded, tendered_minor: null, change_minor: null, staff_label: TOMAS, created_at: new Date(Date.parse(paidAt) + 55 * 60_000).toISOString() });
    }
    for (const [status, after] of state.history ?? []) {
      events.push({ order_id: id, status, actor: status === "new" ? "customer" : status === "out_for_delivery" ? JULES : TOMAS, note: null, created_at: new Date(Date.parse(createdAt) + after * 60_000).toISOString() });
    }
  };

  let index = 0;
  // Today's too, up to an hour or so ago: anything later is on the board below.
  const finished = clock.minutes(-75);
  for (let day = -WEEKS * 7; day <= 0; day++) {
    const date = clock.day(day);
    // Every week a little better than the last.
    const growth = 0.82 + ((day + WEEKS * 7) / (WEEKS * 7)) * 0.3;
    const count = Math.round(BUSY[weekdayIndex(date)]! * growth * (0.85 + clock.random() * 0.3));
    for (let order = 0; order < count; order++) {
      const hour = pick(clock, weekdayIndex(date) === 0 ? ([[9, 2], [10, 3], [11, 4], [12, 7], [13, 6], [14, 2]] as const) : ([[9, 2], [10, 2], [11, 3], [12, 7], [13, 6], [15, 1], [17, 3], [18, 8], [19, 9], [20, 5]] as const));
      const at = clock.at(date, `${String(hour).padStart(2, "0")}:${String(Math.floor(clock.random() * 60)).padStart(2, "0")}`);
      if (at > finished) continue;
      add(++index, at, { status: clock.random() < 0.025 ? "cancelled" : "completed", ...(day > -3 || index % 71 === 0 ? { history: [["new", 0], ["accepted", 2], ["ready", 21], ["completed", 26]] as const } : {}) });
    }
  }
  // Right now: what's on the board.
  add(++index, clock.minutes(-3), { status: "new", channel: "online", fulfillment: "pickup", history: [["new", 0]] });
  add(++index, clock.minutes(-6), { status: "new", channel: "online", fulfillment: "delivery", history: [["new", 0]] });
  add(++index, clock.minutes(-14), { status: "accepted", channel: "online", fulfillment: "pickup", history: [["new", 0], ["accepted", 1]] });
  add(++index, clock.minutes(-19), { status: "accepted", channel: "online", fulfillment: "delivery", history: [["new", 0], ["accepted", 2]] });
  add(++index, clock.minutes(-27), { status: "ready", channel: "online", fulfillment: "pickup", history: [["new", 0], ["accepted", 1], ["ready", 22]] });
  add(++index, clock.minutes(-41), { status: "out_for_delivery", channel: "online", fulfillment: "delivery", history: [["new", 0], ["accepted", 3], ["ready", 24], ["out_for_delivery", 29]] });
  const later = clock.at(clock.day(1), "18:30");
  add(++index, clock.minutes(-55), { status: "new", channel: "online", fulfillment: "pickup", scheduledFor: later, promisedAt: later, history: [["new", 0]] });
  for (const ago of [52, 66]) add(++index, clock.minutes(-ago), { status: "completed", history: [["new", 0], ["accepted", 2], ["ready", 19], ["completed", 24]] });

  return [
    { table: "ordering_orders", rows: orders },
    { table: "ordering_order_lines", rows: lines },
    { table: "ordering_events", rows: numbered(events) },
    { table: "ordering_payments", rows: payments },
  ];
}

export function restaurantBookings(clock: SampleClock): SampleTable[] {
  const notes = ["A birthday. She'll pretend she doesn't want a candle.", "Could we have the corner by the plants?", "One high chair, please.", "Two of us don't eat meat.", "We're in a bit of a hurry: a play at eight.", "First time back since we got engaged here."];
  const rows: SampleRow[] = [];
  let index = 0;
  const add = (date: string, time: string, party: number, status: string, rest: SampleRow = {}) => {
    const who = person(index * 7 + 3);
    index++;
    rows.push({
      id: `booking-${index}`,
      name: who.name,
      phone: who.phone,
      email: index % 2 === 0 ? who.email : null,
      party_size: party,
      service: null,
      date,
      time,
      starts_at: clock.at(date, time),
      notes: index % 4 === 1 ? notes[index % notes.length]! : null,
      status,
      created_at: clock.minutes(-60 * (5 + ((index * 13) % 90))),
      updated_at: clock.minutes(-60 * (2 + ((index * 5) % 30))),
      ...rest,
    });
  };
  for (let day = -8; day <= 13; day++) {
    const date = clock.day(day);
    const weekday = weekdayIndex(date);
    // Mondays the kitchen closes at three.
    const times = weekday === 0 ? ["12:00", "12:45"] : weekday >= 4 && weekday <= 5 ? ["12:30", "18:00", "18:30", "19:15", "19:30", "20:00"] : ["12:15", "18:30", "19:00", "19:45"];
    for (const [at, time] of times.entries()) {
      if (day > 5 && clock.random() < 0.45) continue;
      add(date, time, pick(clock, [[2, 9], [3, 3], [4, 6], [5, 2], [6, 2], [8, 1]] as const), day < 0 ? (clock.random() < 0.06 ? "cancelled" : "done") : (at + day) % 9 === 4 ? "new" : "confirmed");
    }
  }
  add(clock.next(3, 5), "18:00", 16, "new", { service: "The back room", notes: "My parents' fiftieth. Is there somewhere to hang photos?", created_at: clock.minutes(-75), updated_at: clock.minutes(-75) });
  add(clock.next(1, 8), "11:00", 10, "confirmed", { service: "A class of your own", notes: "It's a team day. Two of us have never cooked anything.", staff_note: "Deposit paid. Aprons for ten." });
  return [{ table: "bookings_requests", rows }];
}

export function restaurantEnquiries(clock: SampleClock): SampleTable[] {
  const row = (id: number, kind: "message" | "quote", from: number, message: string, status: string, hoursAgo: number, rest: SampleRow = {}): SampleRow => {
    const who = person(from);
    return { id: `enquiry-${id}`, kind, name: who.name, phone: id % 2 === 0 ? who.phone : null, email: who.email, message, status, staff_note: null, event_date: null, guests: null, created_at: clock.minutes(-60 * hoursAgo), updated_at: clock.minutes(-60 * Math.max(hoursAgo - 3, 0)), ...rest };
  };
  return [
    {
      table: "enquiries_messages",
      rows: [
        row(1, "quote", 9, "The travelling oven, if it's free. It's a street party, so half of them are children and there'll be a bouncy castle. Is there anything we need a permit for?", "new", 2, { event_date: clock.next(5, 40), guests: 80 }),
        row(2, "message", 14, "I left a green umbrella on the back of a chair last night, near the window. It isn't worth anything but it was my dad's.", "new", 5),
        row(3, "quote", 21, "Trays for the office, every second Thursday if it works out. Eleven people, three vegetarians, one who only eats plain pasta.", "new", 21, { event_date: clock.next(3, 6), guests: 11 }),
        row(4, "quote", 27, "Our wedding dinner, the whole place on a Monday. We don't want speeches. We do want the tiramisù.", "replied", 50, { event_date: clock.next(0, 60), guests: 58, staff_note: "Sent the long menu and the price on the phone. They're thinking about it. Call on Thursday." }),
        row(5, "message", 33, "Do you sell the chilli oil that's on the tables? My brother has started taking it home in a jam jar.", "replied", 74),
        row(6, "message", 6, "We're a food photography class of six. Could we come one quiet morning and take pictures of bread?", "replied", 120),
        row(7, "message", 18, "Just wanted to say the person who looked after us on Saturday was wonderful. My mum isn't easy to look after.", "closed", 150),
        row(8, "quote", 24, "Pizza for forty at a school fair.", "closed", 340, { event_date: clock.next(5, -9), guests: 40, staff_note: "Done, and paid." }),
      ],
    },
  ];
}

export function restaurantReviews(clock: SampleClock): SampleTable[] {
  const row = (id: number, from: number, rating: number, text: string, daysAgo: number, rest: SampleRow = {}): SampleRow => ({
    id: `review-${id}`,
    name: shortName(person(from).name),
    rating,
    text,
    source: "",
    source_url: null,
    email: null,
    said_on: clock.day(-daysAgo),
    status: "shown",
    is_featured: false,
    reply: "",
    created_at: clock.at(clock.day(-daysAgo), "21:10"),
    ...rest,
  });
  return [
    {
      table: "reviews_reviews",
      rows: [
        row(1, 4, 5, "We came in soaked, forty minutes late, with a toddler who'd just lost a shoe. They sat us by the oven, brought him a ball of dough to play with, and found the shoe.", 12, { is_featured: true }),
        row(2, 11, 5, "The ragù tastes like somebody's been worrying about it since yesterday. I've since learned that they have.", 20, { is_featured: true }),
        row(3, 23, 5, "Best crust in the city. I've done the research, and I have the trousers to prove it.", 33, { is_featured: true, source: "Google" }),
        row(4, 30, 4, "Lovely food and very kind people. It gets loud on a Friday, so ask for the garden corner if you want to talk.", 8, { reply: "Fair point, and good advice. Before seven it's calmer, and we're putting felt under the chairs. Wren" }),
        row(5, 16, 5, "I ate by myself at the bar with a book, and nobody made it strange. That's rarer than good pizza.", 41),
        row(6, 2, 5, "Ordered online at noon on a Tuesday, and picked it up nineteen minutes later, still hot. The box had a drawing of a dog on it. We don't have a dog. We loved it.", 26),
        row(7, 37, 4, "The dough class is worth every cent. I'd have liked it to be a bit longer, but by then I was very full.", 47, { reply: "We keep trying to make it longer, and people keep falling asleep. Come back for the bread one. Odile" }),
        row(8, 19, 5, "They remembered my name after one visit, and that I'd had an exam. I passed, by the way.", 58, { source: "Google" }),
        row(9, 26, 5, "A room where nobody's in a rush, and the bread's worth crossing town for.", 90, { name: "Food pages", source: "The Lantern Street Weekly" }),
        row(10, 13, 5, "Had my birthday there. They pretended not to know until the lights went out. Ten out of ten, would be surprised again.", 1, { status: "new", email: person(13).email }),
        row(11, 35, 3, "Food was great, but we waited half an hour for the bill on Saturday. We'd still come back.", 2, { status: "new", email: person(35).email }),
        row(12, 5, 1, "BUY CHEAP WATCHES", 15, { status: "hidden", name: "watch shop" }),
      ],
    },
  ];
}

/** "Amara O.", as people sign a review. */
const shortName = (name: string) => name.replace(/^(\S+) (\S).*$/, "$1 $2.");

/** Ways people make an email from their name, so nobody turns up twice with the same one: "amara.obi", "aobi", "obi.amara". */
function emailFor(name: string, way: number): string {
  const [first = "", last = ""] = name.toLowerCase().split(" ");
  return `${[`${first}.${last}`, `${first.slice(0, 1)}${last}`, `${last}.${first}`][way] ?? `${first}${way}`}@example.com`;
}

export function restaurantSubscribers(clock: SampleClock): SampleTable[] {
  const rows: SampleRow[] = [];
  for (let index = 0; index < 86; index++) {
    const who = person(index);
    const daysAgo = Math.floor(((index * 37) % 180) ** 1.05 / 1.3);
    const left = index % 21 === 20;
    rows.push({
      id: `subscriber-${index + 1}`,
      email: emailFor(who.name, Math.floor(index / PEOPLE_COUNT)),
      name: index % 3 === 0 ? "" : who.name.split(" ")[0]!,
      status: left ? "off" : "on",
      source: index % 9 === 4 ? "staff" : "site",
      consent: "We only use it to write to you. Every email has a link to leave.",
      token: `sample-${code(clock, 30)}`,
      joined_at: clock.minutes(-daysAgo * 1440 - ((index * 53) % 900)),
      left_at: left ? clock.minutes(-Math.floor(daysAgo / 2) * 1440) : null,
    });
  }
  return [{ table: "newsletter_subscribers", rows }];
}

const LINE_COOK = `You'll run the pasta station four nights a week, and learn the oven on the fifth if you want to.

## What it's like

There are four of you on a busy night. We start at two, eat together at half past four, and we're usually wiped down by eleven. We don't shout. If something burns, we make another one.

## What we're looking for

- A year or more in a kitchen, any kitchen. It doesn't need to be Italian.
- You taste things. All day long.
- You'd rather say "I don't know" than guess.

## What you get

- $24 to $27 an hour, and a full share of the tips, which come to about $5 an hour more.
- Two days off in a row, the same ones every week.
- Dental, after three months.
- Dinner, every shift, sitting down.`;

const BAKER = `Two mornings a week, Saturday and Sunday, from half past five. You'd be in with Odile, who has been doing this for thirty years and hums.

You'll shape, score and bake about forty loaves, then help set up for brunch. If you've only baked at home but you've baked a *lot* at home, we want to hear from you.

It's dark when you start and you're done by one. You get a loaf to take with you, every time.`;

const HOST = `You're the first person people see and the last one they thank. You'll look after the door and the book on Friday and Saturday evenings, with Wren showing you how it's done.

You don't need experience. You need to like people, including the ones who are late, and to be able to do a small sum with someone talking to you.`;

export function restaurantJobs(clock: SampleClock): SampleTable[] {
  const apply = (id: number, job: readonly [string, string] | null, from: number, message: string, status: string, hoursAgo: number, rest: SampleRow = {}): SampleRow => {
    const who = person(from);
    return { id: `application-${id}`, opening_id: job?.[0] ?? null, opening_title: job?.[1] ?? "", name: who.name, email: who.email, phone: who.phone, message, link: null, status, staff_note: "", created_at: clock.minutes(-60 * hoursAgo), updated_at: clock.minutes(-60 * hoursAgo), ...rest };
  };
  const cook = ["job-line-cook", "Line cook"] as const;
  const baker = ["job-weekend-baker", "Weekend baker"] as const;
  return [
    {
      table: "jobs_openings",
      rows: [
        { id: "job-line-cook", slug: "line-cook", title: "Line cook", team: "Kitchen", summary: "Pasta station, four nights a week, with people who say please.", body: LINE_COOK, kind: "full", pay: "$24 to $27 an hour, plus tips", hours: "Wednesday to Saturday, from two", closes_on: null, status: "open", position: 1 },
        { id: "job-weekend-baker", slug: "weekend-baker", title: "Weekend baker", team: "Bakery", summary: "Two early mornings, forty loaves, and the best smell in the city.", body: BAKER, kind: "part", pay: "$23 an hour", hours: "Saturday and Sunday, 5:30 a.m. to 1 p.m.", closes_on: clock.day(24), status: "open", position: 2 },
        { id: "job-host", slug: "host", title: "Host", team: "Front of house", summary: "Friday and Saturday evenings at the door. We'll teach you the rest.", body: HOST, kind: "part", pay: "$19 an hour, plus tips", hours: "Two evenings a week", closes_on: null, status: "open", position: 3 },
        { id: "job-driver", slug: "delivery-driver", title: "Delivery driver", team: "Front of house", summary: "Your own bike or car, five evenings a week.", body: "", kind: "part", pay: "$19 an hour, plus tips", hours: "", closes_on: null, status: "closed", position: 4 },
      ],
    },
    {
      table: "jobs_applications",
      rows: [
        apply(1, cook, 12, "Three years on the line at a hotel, the last one on sauces. I'm looking for somewhere with fewer covers and more taste. I can start two weeks after you say yes.", "new", 7, { link: "https://example.com/cv/mateo" }),
        apply(2, baker, 33, "I've baked every Sunday since I was fourteen and my neighbours have started leaving notes. I've never been paid for it. I'm up at five anyway.", "new", 19, { link: "https://example.com/bread" }),
        apply(3, null, 8, "I'm a potter, and I make plates. You break plates, I'd guess. Could we talk?", "new", 44),
        apply(4, cook, 24, "I was a sous chef for six years, then I had twins. I'd like to come back to it slowly, and four nights sounds about right.", "talking", 98, { staff_note: "Lovely on the phone. Trial shift on Thursday." }),
        apply(5, ["job-driver", "Delivery driver"], 28, "I've got a cargo bike and strong opinions about cycle lanes.", "hired", 400, { staff_note: "Started. Keeps the bags level." }),
      ],
    },
  ];
}

export function restaurantLoyalty(clock: SampleClock): SampleTable[] {
  const NEEDED = 10;
  const cards: SampleRow[] = [];
  const events: SampleRow[] = [];
  const cardCode = codes(clock, 6, "34679ACDEFGHJKMNPQRTUVWXYZ");
  for (let index = 0; index < 34; index++) {
    const who = person(index);
    // A few people come all the time, most come now and then.
    const ever = Math.max(1, Math.round(26 * (1 - index / 34) ** 2 + clock.random() * 3));
    const every = Math.max(2, Math.round(44 / ever));
    let stamps = 0;
    let rewards = 0;
    let given = 0;
    const id = `card-${index + 1}`;
    for (let visit = ever; visit > 0; visit--) {
      const at = clock.at(clock.day(-1 - (visit - 1) * every - (index % 3)), `${12 + ((index + visit) % 8)}:${String((index * 7 + visit * 11) % 60).padStart(2, "0")}`);
      events.push({ card_id: id, kind: "stamp", amount: 1, staff: visit % 3 === 0 ? KIT : WREN, created_at: at });
      if (++stamps === NEEDED) {
        stamps = 0;
        rewards++;
      } else if (rewards > 0 && stamps === 2 && index % 4 !== 1) {
        rewards--;
        given++;
        events.push({ card_id: id, kind: "reward", amount: 1, staff: WREN, created_at: new Date(Date.parse(at) + 60_000).toISOString() });
      }
    }
    cards.push({
      id,
      code: cardCode(),
      token: `sample-${code(clock, 30)}`,
      name: who.name.split(" ")[0]!,
      phone: who.phone,
      stamps,
      rewards,
      stamps_ever: ever,
      rewards_ever: given,
      created_at: clock.at(clock.day(-ever * every - 2), "13:00"),
      used_at: clock.at(clock.day(-1 - (index % 3)), `${12 + (index % 8)}:20`),
    });
  }
  return [
    { table: "loyalty_cards", rows: cards },
    { table: "loyalty_events", rows: numbered(events) },
  ];
}

export function restaurantInsights(clock: SampleClock, href: (route: string, params?: Readonly<Record<string, string>>) => string | null): SampleTable[] {
  const pages: SampleRow[] = [];
  const visits: SampleRow[] = [];
  const everyPage: readonly (readonly [string | null, number])[] = [
    ["/", 0.86],
    [href("catalog.index"), 0.71],
    [href("bookings.index"), 0.24],
    [href("ordering.checkout"), 0.17],
    [href("website.page", { page: "about" }), 0.13],
    [href("events.index"), 0.12],
    [href("blog.index"), 0.1],
    [href("gallery.index"), 0.09],
    [href("blog.post", { post: "three-days" }), 0.08],
    [href("services.index"), 0.07],
    [href("enquiries.contact"), 0.06],
    [href("events.event", { event: "dough-class" }), 0.05],
    [href("jobs.index"), 0.03],
  ];
  const shares = everyPage.filter((entry): entry is readonly [string, number] => entry[0] !== null);
  const sources = [["Google", 0.44], ["", 0.27], ["Instagram", 0.16], ["Facebook", 0.05], ["Tripadvisor", 0.04], ["lanternstreet.example", 0.03]] as const;
  const week = [0.72, 0.78, 0.86, 1, 1.42, 1.5, 1.2];
  for (let back = 185; back >= 0; back--) {
    const day = clock.day(-back);
    const today = back === 0 ? 0.45 : 1;
    const count = Math.round(118 * week[weekdayIndex(day)]! * (0.7 + ((185 - back) / 185) * 0.5) * (0.88 + clock.random() * 0.24) * today);
    visits.push({ day, kind: "all", value: "", visits: count });
    const phones = Math.round(count * (0.7 + clock.random() * 0.06));
    visits.push({ day, kind: "device", value: "phone", visits: phones }, { day, kind: "device", value: "computer", visits: count - phones });
    for (const [value, share] of sources) {
      const from = Math.round(count * share * (0.85 + clock.random() * 0.3));
      if (from > 0) visits.push({ day, kind: "source", value, visits: from });
    }
    for (const [path, share] of shares) {
      const views = Math.round(count * share * (0.85 + clock.random() * 0.3));
      if (views > 0) pages.push({ day, path, views });
    }
  }
  return [
    { table: "insights_pages", rows: pages },
    { table: "insights_visits", rows: visits },
  ];
}

export function restaurantTeam(clock: SampleClock): SampleTable[] {
  const member = (id: string, name: string, role: string, level: string | null, minutesAgo: number): SampleRow => ({ id: `staff-${id}`, name, email: `${id}@example.com`, role, level, is_active: true, last_seen_at: clock.minutes(-minutesAgo) });
  const did = (minutesAgo: number, actor: string, module: string, summary: string): SampleRow => ({ actor, module, summary, created_at: clock.minutes(-minutesAgo) });
  return [
    {
      table: "core_staff",
      rows: [
        member("tomas", TOMAS, "manager", null, 24),
        // Editors and writers keep a role older releases know, and the finer one beside it: see core/permissions.ts.
        member("ines", INES, "driver", "editor", 130),
        member("wren", WREN, "staff", null, 9),
        member("kit", KIT, "driver", "writer", 190),
        member("jules", JULES, "driver", null, 41),
      ],
    },
    {
      table: "core_activity",
      rows: numbered([
        did(3010, TOMAS, "catalog", "Marked Strawberry panna cotta sold out"),
        did(2890, INES, "events", "Put “Sunday supper” on the site"),
        did(2700, TOMAS, "catalog", "Changed the price of Cedar salmon"),
        did(1610, INES, "blog", "Published “Three days to make a pizza, ninety seconds to cook it”"),
        did(1480, WREN, "bookings", "Confirmed a booking for 6"),
        did(1390, WREN, "loyalty", "Gave Amara a reward"),
        did(420, INES, "reviews", "Answered Ana M.'s review"),
        did(260, TOMAS, "core", "Changed the hours for a holiday"),
        did(190, KIT, "blog", "Sent “How to choose a wine without a lecture” for review"),
        did(75, WREN, "bookings", "Confirmed a booking for 2"),
        did(24, TOMAS, "catalog", "Counted Dark rye: 4 left"),
      ]),
    },
  ];
}

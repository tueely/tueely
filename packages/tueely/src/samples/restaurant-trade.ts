/**
 * Six weeks of the sample restaurant being open: orders, bookings,
 * messages, reviews and everyone who signed up for something. It's what
 * makes the admin look like a business and not an empty form.
 */
import { weekdayIndex } from "../core/index.js";
import { orderTables, subscriberTables, visitTables } from "./activity.js";
import { onSale } from "./catalog.js";
import type { SampleClock } from "./clock.js";
import { code, codes, INES, JULES, KIT, person, pick, TOMAS, WREN } from "./people.js";
import { RESTAURANT_SHIPPING, SECTIONS } from "./restaurant-catalog.js";
import { numbered, type SampleRow, type SampleTable } from "./sql.js";

/** Six weeks of orders. Every week a little better than the last. */
export const restaurantOrders = (clock: SampleClock): SampleTable[] =>
  orderTables(clock, {
    items: onSale(SECTIONS),
    weeks: 6,
    busy: [9, 11, 12, 15, 24, 27, 19],
    hours: (weekday) => (weekday === 0 ? [[9, 2], [10, 3], [11, 4], [12, 7], [13, 6], [14, 2]] : [[9, 2], [10, 2], [11, 3], [12, 7], [13, 6], [15, 1], [17, 3], [18, 8], [19, 9], [20, 5]]),
    counter: 0.4,
    tills: [[WREN, 5], [KIT, 3], [TOMAS, 1]],
    kitchen: TOMAS,
    driver: JULES,
    streets: ["Lantern Street", "Alder Avenue", "Quarry Road", "Mill Lane", "Harbord Row", "Clement Street", "Tannery Way", "Orchard Crescent"],
    city: "Toronto",
    notes: ["Extra napkins, please.", "Ring twice, the bell is shy.", "No onions on anything.", "It's a birthday. Could you write Happy 7th on the box?", "Leave it with the front desk.", "Well done on the crust, please."],
    tax: 0.13,
    delivers: true,
    ships: {
      share: 0.08,
      items: onSale(SECTIONS.filter((section) => section.id === "larder")),
      rates: RESTAURANT_SHIPPING.rates,
      to: [
        { line1: "18 Tern Street", line2: "", city: "Kingston", region: "ON", postalCode: "K7L 0A1", country: "CA" },
        { line1: "402 Cannery Row", line2: "Unit 11", city: "Victoria", region: "BC", postalCode: "V8W 0A1", country: "CA" },
        { line1: "6 Orchard Hill", line2: "", city: "Wolfville", region: "NS", postalCode: "B4P 0A1", country: "CA" },
      ],
    },
    tips: true,
    takes: { pickup: 26, delivery: 47 },
    open: [
      { ago: 3, status: "new" },
      { ago: 6, status: "new", fulfillment: "delivery" },
      { ago: 14, status: "accepted", steps: [["accepted", 1]] },
      { ago: 19, status: "accepted", fulfillment: "delivery", steps: [["accepted", 2]] },
      { ago: 27, status: "ready", steps: [["accepted", 1], ["ready", 22]] },
      { ago: 41, status: "out_for_delivery", fulfillment: "delivery", steps: [["accepted", 3], ["ready", 24], ["out_for_delivery", 29]] },
      { ago: 55, status: "new", scheduledFor: clock.at(clock.day(1), "18:30") },
      { ago: 230, status: "accepted", fulfillment: "shipping", steps: [["accepted", 12]] },
    ],
  });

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
        row(5, 16, 5, "I ate by myself at the counter with a book, and nobody made it strange. That's rarer than good pizza.", 41),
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

export const restaurantSubscribers = (clock: SampleClock): SampleTable[] => subscriberTables(clock, 86);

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

export const restaurantInsights = (clock: SampleClock, href: (route: string, params?: Readonly<Record<string, string>>) => string | null): SampleTable[] =>
  visitTables(clock, {
    pages: [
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
    ],
    sources: [["Google", 0.44], ["", 0.27], ["Instagram", 0.16], ["Facebook", 0.05], ["Tripadvisor", 0.04], ["lanternstreet.example", 0.03]],
    daily: 118,
    week: [0.72, 0.78, 0.86, 1, 1.42, 1.5, 1.2],
  });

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
        did(190, KIT, "blog", "Sent “How to choose a coffee without a lecture” for review"),
        did(75, WREN, "bookings", "Confirmed a booking for 2"),
        did(24, TOMAS, "catalog", "Counted Dark rye: 4 left"),
      ]),
    },
  ];
}

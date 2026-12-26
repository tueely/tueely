/**
 * What goes on at any made-up business, as rows: orders, forms people sent
 * in, everyone on the newsletter, and half a year of visits. Each sample
 * brings its own names, prices and words.
 */
import { postalLines, weekdayIndex, type PostalAddress, type ResolvedSite } from "../core/index.js";
import type { SampleItem } from "./catalog.js";
import type { SampleClock } from "./clock.js";
import { code, codes, person, PEOPLE_COUNT, pick, someone } from "./people.js";
import { numbered, type SampleRow, type SampleTable } from "./sql.js";

/** Orders that go by post. */
export interface SampleShipping {
  /** How many of the website's orders are sent, from 0 to 1. */
  readonly share: number;
  /** What can go. */
  readonly items: readonly SampleItem[];
  /** The ways to send them, as in the setting: the first of those for the country, most of the time. */
  readonly rates: readonly { readonly name: string; readonly places: readonly string[]; readonly priceMinor: number; readonly eachMinor: number; readonly takes: string; readonly taxRate: number | null }[];
  readonly to: readonly PostalAddress[];
}

/** From when it's ordered until it's posted, the next day. */
const POSTED_AFTER = 1380;
const CARRIER = "Canada Post";

export interface SampleTrade {
  readonly items: readonly SampleItem[];
  readonly weeks: number;
  /** Orders on an ordinary Monday, Tuesday and so on. */
  readonly busy: readonly number[];
  /** When people order, by weekday (0 is Monday): the hour, and how often. */
  readonly hours: (weekday: number) => readonly (readonly [hour: number, weight: number])[];
  /** How often an order is taken at the counter instead of online, from 0 to 1. */
  readonly counter: number;
  /** Who takes orders at the counter, and how often. */
  readonly tills: readonly (readonly [name: string, weight: number])[];
  /** Who marks orders done, and who brings them. */
  readonly kitchen: string;
  readonly driver: string;
  readonly streets: readonly string[];
  readonly city: string;
  readonly notes: readonly string[];
  /** Sales tax: 0.13 is 13%. */
  readonly tax: number;
  /** Without delivery every order is picked up, or sent. */
  readonly delivers: boolean;
  readonly ships?: SampleShipping;
  readonly tips: boolean;
  /** Minutes from ordering until it's collected or delivered. */
  readonly takes: { readonly pickup: number; readonly delivery: number };
  /** What isn't finished yet: how many minutes ago it came in, and how far along it is. */
  readonly open: readonly SampleOpenOrder[];
}

export interface SampleOpenOrder {
  readonly ago: number;
  readonly status: "new" | "accepted" | "ready" | "out_for_delivery";
  readonly fulfillment?: "pickup" | "delivery" | "shipping";
  /** When it's for, if not as soon as it can be. */
  readonly scheduledFor?: string;
  /** Minutes after it came in that it got to each step. */
  readonly steps?: readonly (readonly [status: string, after: number])[];
}

export function orderTables(clock: SampleClock, trade: SampleTrade): SampleTable[] {
  const orders: SampleRow[] = [];
  const lines: Array<Record<string, string | number | null>> = [];
  const events: SampleRow[] = [];
  const payments: SampleRow[] = [];
  const orderCode = codes(clock, 4);
  let receipt = 1000;

  const add = (index: number, createdAt: string, state: { readonly status: string; readonly channel?: "online" | "counter"; readonly fulfillment?: "pickup" | "delivery" | "shipping"; readonly scheduledFor?: string; readonly promisedAt?: string; readonly history?: readonly (readonly [string, number])[] }) => {
    const channel = state.channel ?? pick(clock, [["online", 1 - trade.counter], ["counter", trade.counter]] as const);
    // Too late for yesterday's post: it's collected.
    const share = trade.ships && Date.parse(createdAt) < Date.parse(clock.minutes(-POSTED_AFTER - 60)) ? trade.ships.share : 0;
    const fulfillment = channel === "counter" ? "counter" : (state.fulfillment ?? pick(clock, [["pickup", trade.delivers ? 0.6 * (1 - share) : 1 - share], ["delivery", trade.delivers ? 0.4 * (1 - share) : 0], ["shipping", share]] as const));
    const parcel = fulfillment === "shipping" && trade.ships ? parcelOf(clock, trade.ships) : null;
    const items = parcel && trade.ships ? trade.ships.items : trade.items;
    const who = channel === "counter" ? null : someone(clock);
    const id = `order-${index}`;

    const count = Math.min(pick(clock, [[1, 3], [2, 5], [3, 4], [4, 2]] as const), items.length);
    const chosen = new Set<SampleItem>();
    while (chosen.size < count) chosen.add(pick(clock, items.map((item) => [item, item.popular] as const)));
    let subtotal = 0;
    let things = 0;
    for (const [position, item] of [...chosen].entries()) {
      const options = (item.choices ?? []).flatMap((choice) => {
        if (choice.min === 0 && clock.random() > 0.25) return [];
        const option = choice.min > 0 && clock.random() < 0.7 ? choice.options[0] : choice.options[Math.floor(clock.random() * choice.options.length)];
        return option ? [{ group: choice.name, name: option[0], priceMinor: option[1] }] : [];
      });
      const unit = item.price + options.reduce((sum, option) => sum + option.priceMinor, 0);
      const quantity = pick(clock, [[1, 7], [2, 3], [3, 0.6]] as const);
      subtotal += unit * quantity;
      things += quantity;
      lines.push({ id: `${id}-${position + 1}`, order_id: id, item_id: item.id, name: item.name, options: options.length > 0 ? JSON.stringify(options) : null, unit_price_minor: unit, quantity, line_total_minor: unit * quantity, cost_minor: item.cost, position });
    }

    const delivery = parcel ? parcel.rate.priceMinor + parcel.rate.eachMinor * (things - 1) : fulfillment === "delivery" ? 399 + 100 * Math.floor(clock.random() * 4) : 0;
    const tax = parcel ? Math.round((subtotal + delivery) * (parcel.rate.taxRate === null ? trade.tax : parcel.rate.taxRate / 10_000)) : Math.round(subtotal * trade.tax);
    const tip = trade.tips && channel === "online" && !parcel && clock.random() < 0.55 ? Math.round((subtotal * pick(clock, [[10, 2], [15, 5], [20, 2]] as const)) / 100) : 0;
    const total = subtotal + delivery + tax + tip;
    const isDone = state.status === "completed";
    const inStore = channel === "online" && !parcel && clock.random() < 0.3;
    const isPaid = isDone || (channel === "online" && !inStore && state.status !== "cancelled");
    const paidAt = isDone ? new Date(Date.parse(createdAt) + (inStore ? trade.takes.pickup : 1) * 60_000).toISOString() : createdAt;
    const takes = parcel ? POSTED_AFTER : channel === "counter" ? 0 : trade.takes[fulfillment === "delivery" ? "delivery" : "pickup"];
    const street = trade.streets[Math.floor(clock.random() * trade.streets.length)]!;
    const staff = channel === "counter" ? pick(clock, trade.tills) : null;
    // Now and then something comes back: one of the first thing on the order, with its tax.
    const returned = isDone && index % 71 === 0 ? lines.find((line) => line.id === `${id}-1`) : undefined;
    const refunded = returned ? Math.round(Number(returned.unit_price_minor) * (1 + trade.tax)) : 0;
    if (returned) returned.refunded_quantity = 1;
    orders.push({
      id,
      code: `A-${orderCode()}`,
      token: `sample-${code(clock, 24)}`,
      channel,
      status: state.status,
      // A parcel is kept as a delivery with a way of sending it.
      fulfillment: parcel ? "delivery" : fulfillment,
      customer_name: who?.name ?? "",
      customer_phone: who?.phone ?? null,
      customer_email: who && (parcel || clock.random() < 0.6) ? who.email : null,
      notes: channel === "online" && !parcel && clock.random() < 0.14 ? trade.notes[Math.floor(clock.random() * trade.notes.length)]! : null,
      scheduled_for: state.scheduledFor ?? null,
      promised_at: state.promisedAt ?? (channel === "online" && !parcel ? new Date(Date.parse(createdAt) + takes * 60_000).toISOString() : null),
      address: parcel ? postalLines(parcel.to, { locale: "en", home: "CA" }).join(", ") : fulfillment === "delivery" ? `${12 + Math.floor(clock.random() * 180)} ${street}, ${trade.city}` : null,
      address_details: fulfillment === "delivery" && clock.random() < 0.4 ? `Unit ${2 + Math.floor(clock.random() * 30)}` : null,
      distance_km: fulfillment === "delivery" ? Math.round((1 + clock.random() * 5) * 10) / 10 : null,
      ship_method: parcel?.rate.name ?? null,
      ship_takes: parcel?.rate.takes ?? null,
      ship_to: parcel ? JSON.stringify(parcel.to) : null,
      carrier: parcel && isDone ? CARRIER : null,
      tracking_number: parcel && isDone ? parcel.number : null,
      tracking_url: parcel && isDone ? `https://www.canadapost-postescanada.ca/track-reperage/en#/details/${parcel.number}` : null,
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
      completed_at: isDone ? new Date(Date.parse(createdAt) + takes * 60_000).toISOString() : null,
      cancelled_at: state.status === "cancelled" ? createdAt : null,
    });
    if (isPaid) {
      const method = channel === "counter" ? pick(clock, [["card", 7], ["cash", 3]] as const) : inStore ? "in_store" : "online";
      const tendered = method === "cash" ? Math.ceil(total / 1000) * 1000 : null;
      payments.push({ id: `${id}-payment`, order_id: id, kind: "payment", method, amount_minor: total, tendered_minor: tendered, change_minor: tendered === null ? null : tendered - total, staff_label: staff, created_at: paidAt });
      if (refunded > 0) payments.push({ id: `${id}-refund`, order_id: id, kind: "refund", method: method === "in_store" ? "cash" : method, amount_minor: refunded, tendered_minor: null, change_minor: null, staff_label: trade.kitchen, created_at: new Date(Date.parse(paidAt) + 55 * 60_000).toISOString() });
    }
    for (const [status, after] of parcel && isDone && state.history ? ([["new", 0], ["accepted", 45], ["completed", POSTED_AFTER]] as const) : (state.history ?? [])) {
      events.push({ order_id: id, status, actor: status === "new" ? "customer" : status === "out_for_delivery" ? trade.driver : trade.kitchen, note: parcel && status === "completed" ? `${CARRIER} ${parcel.number}` : null, created_at: new Date(Date.parse(createdAt) + after * 60_000).toISOString() });
    }
  };

  let index = 0;
  // Up to the last one there was time to finish. What isn't done yet comes below.
  const finished = clock.minutes(-Math.max(trade.takes.pickup, trade.takes.delivery) - 25);
  for (let day = -trade.weeks * 7; day <= 0; day++) {
    const date = clock.day(day);
    // Every week a little better than the last.
    const growth = 0.82 + ((day + trade.weeks * 7) / (trade.weeks * 7)) * 0.3;
    const count = Math.round(trade.busy[weekdayIndex(date)]! * growth * (0.85 + clock.random() * 0.3));
    for (let order = 0; order < count; order++) {
      const hour = pick(clock, trade.hours(weekdayIndex(date)));
      const at = clock.at(date, `${String(hour).padStart(2, "0")}:${String(Math.floor(clock.random() * 60)).padStart(2, "0")}`);
      if (at > finished) continue;
      add(++index, at, { status: clock.random() < 0.025 ? "cancelled" : "completed", ...(day > -3 || index % 71 === 0 ? { history: [["new", 0], ["accepted", 2], ["ready", trade.takes.pickup - 5], ["completed", trade.takes.pickup]] as const } : {}) });
    }
  }
  for (const { ago, status, fulfillment = "pickup", scheduledFor, steps = [] } of trade.open) {
    add(++index, clock.minutes(-ago), { status, channel: "online", fulfillment, ...(scheduledFor ? { scheduledFor, promisedAt: scheduledFor } : {}), history: [["new", 0], ...steps] });
  }

  return [
    { table: "ordering_orders", rows: orders },
    { table: "ordering_order_lines", rows: lines },
    { table: "ordering_events", rows: numbered(events) },
    { table: "ordering_payments", rows: payments },
  ];
}

/** Where one goes and how, with a number that no real parcel has. */
function parcelOf(clock: SampleClock, { rates, to: places }: SampleShipping) {
  const to = places[Math.floor(clock.random() * places.length)]!;
  const offered = rates.filter((rate) => rate.places.includes(to.country));
  const rate = (clock.random() < 0.8 ? offered[0] : offered.at(-1)) ?? rates.at(-1)!;
  return { to, rate, number: `0000${code(clock, 12, "0123456789")}` };
}

/** A question of a sample form, and how people answer it. */
export interface SampleQuestion {
  readonly kind: string;
  readonly label: string;
  readonly hint?: string;
  readonly isRequired?: boolean;
  readonly isHalf?: boolean;
  readonly isPrivate?: boolean;
  readonly options?: readonly string[];
  /** The route of the page it's about. */
  readonly page?: string;
  /** How a made-up person answers it. */
  readonly say?: (clock: SampleClock, index: number) => string;
}

/** A form, and how many people have sent it. */
export interface SampleForm {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly intro: string;
  readonly questions: readonly SampleQuestion[];
  readonly button: string;
  readonly thanks: string;
  readonly place: "header" | "footer" | "none";
  readonly count: number;
  /** Whether some people leave their name out. */
  readonly isNameless?: boolean;
  /** What staff wrote about the answer in this place in the list, newest first. */
  readonly notes?: Readonly<Record<number, string>>;
}

/** Answers from the last month: the newest is from this morning. */
export function formTables(clock: SampleClock, site: ResolvedSite, forms: readonly SampleForm[]): SampleTable[] {
  const answers: SampleRow[] = [];
  for (const [at, form] of forms.entries()) {
    for (let index = 0; index < form.count; index++) {
      const who = person(at * 13 + index * 3 + 2);
      const names = form.isNameless && clock.random() < 0.5 ? { name: "", email: "", phone: "" } : who;
      const said = form.questions.map((question, position) => {
        const text = question.say?.(clock, at * 13 + index) ?? (question.kind === "name" ? names.name : question.kind === "email" ? names.email : question.kind === "phone" ? names.phone : "");
        return { id: `q${position + 1}`, kind: question.kind, label: question.label, text, ...(question.isPrivate ? { isPrivate: true } : {}) };
      });
      const first = (kind: string) => said.find((answer) => answer.kind === kind && answer.text)?.text ?? "";
      // The newest is from this morning, the oldest from a month ago.
      const days = Math.round((index / form.count) ** 1.4 * 30);
      const status = index < 2 ? "new" : index < 4 ? "doing" : pick(clock, [["done", 7], ["dropped", 1], ["doing", 1]] as const);
      answers.push({
        id: `${form.id}-${index + 1}`,
        form_id: form.id,
        name: first("name"),
        email: first("email"),
        phone: first("phone"),
        answers: JSON.stringify(said),
        status,
        staff_note: form.notes?.[index] ?? "",
        created_at: clock.minutes(-(95 + days * 1440 + Math.floor(clock.random() * 500))),
      });
    }
  }
  return [
    {
      table: "forms_forms",
      rows: forms.map(({ questions, count: _count, isNameless: _nameless, notes: _notes, ...form }) => ({
        ...form,
        is_open: true,
        questions: JSON.stringify(
          questions.map(({ say: _say, page, ...question }, position) => ({ id: `q${position + 1}`, hint: "", isRequired: false, isHalf: false, isPrivate: false, options: [], href: page && site.hasRoute(page) ? site.href(page) : "", ...question })),
        ),
      })),
    },
    { table: "forms_answers", rows: answers },
  ];
}

/** Ways people make an email from their name, so nobody turns up twice with the same one: "amara.obi", "aobi", "obi.amara". */
function emailFor(name: string, way: number): string {
  const [first = "", last = ""] = name.toLowerCase().split(" ");
  return `${[`${first}.${last}`, `${first.slice(0, 1)}${last}`, `${last}.${first}`][way] ?? `${first}${way}`}@example.com`;
}

/** Everyone on the newsletter, some of whom have left it. */
export function subscriberTables(clock: SampleClock, count: number): SampleTable[] {
  const rows: SampleRow[] = [];
  for (let index = 0; index < count; index++) {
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

export interface SampleVisits {
  /** Pages, and how many of each hundred visits see them: 0.71 is 71. A page the site doesn't have is null. */
  readonly pages: readonly (readonly [path: string | null, share: number])[];
  /** Where people come from, and how often. "" is straight to the address. */
  readonly sources: readonly (readonly [name: string, share: number])[];
  /** Visits on an ordinary day, and how each weekday differs from it. */
  readonly daily: number;
  readonly week: readonly number[];
}

/** Half a year of visits. */
export function visitTables(clock: SampleClock, { pages: everyPage, sources, daily, week }: SampleVisits): SampleTable[] {
  const pages: SampleRow[] = [];
  const visits: SampleRow[] = [];
  const shares = everyPage.filter((entry): entry is readonly [string, number] => entry[0] !== null);
  for (let back = 185; back >= 0; back--) {
    const day = clock.day(-back);
    const today = back === 0 ? 0.45 : 1;
    const count = Math.round(daily * week[weekdayIndex(day)]! * (0.7 + ((185 - back) / 185) * 0.5) * (0.88 + clock.random() * 0.24) * today);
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

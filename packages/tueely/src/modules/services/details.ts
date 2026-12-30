/**
 * What can be said about a service besides its words, and the two lists it
 * can have: the times it's on, and its other prices. Plain functions, so
 * the admin's page has them as well.
 */
import { parseClockTime, readRows, readText, WEEKDAYS, type Weekday } from "../../core/index.js";

/** How it's priced. */
export const PRICE_KINDS = ["fixed", "from", "free", "ask"] as const;
export type PriceKind = (typeof PRICE_KINDS)[number];

/** What a price is for. Empty for all of it. */
export const PRICE_UNITS = ["", "hour", "person", "session", "day", "week", "month", "term", "year"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

/** Whether there's room. Empty when there's nothing to say about it, as with a haircut. */
export const AVAILABILITY = ["", "open", "few", "waitlist", "full", "soon"] as const;
export type Availability = (typeof AVAILABILITY)[number];

/** When it's on: "Monday and Wednesday, 5:00 to 6:30, girls". */
export interface ServiceTime {
  readonly id: string;
  readonly days: readonly Weekday[];
  /** "17:30", by the business's clock. Empty when it's only the day that matters. */
  readonly starts: string;
  readonly ends: string;
  /** What this time is: "Girls", "Level 2", "In the small room". */
  readonly note: string;
}

/** A price beside the main one: "Registration, once a year", $50. */
export interface OtherPrice {
  readonly id: string;
  readonly label: string;
  /** In the currency's smallest unit. */
  readonly minor: number;
  readonly unit: PriceUnit;
}

export const MOST_TIMES = 20;
export const MOST_PRICES = 12;

/** How many lines of times a card has room for. */
const LINES = 4;
/** How many of them it shows. One too many is shown too: a line that says there's one more takes the same room. */
export const linesOnCard = (count: number): number => (count > LINES + 1 ? LINES : count);

/** Times that are on the same days and are the same thing, so that a class at four, at five and at six is said once. */
export function sameTimes(times: readonly ServiceTime[]): readonly (readonly [ServiceTime, ...ServiceTime[]])[] {
  const groups = new Map<string, [ServiceTime, ...ServiceTime[]]>();
  for (const time of times) {
    // One without an hour has nothing to be put beside.
    const key = time.starts ? `${time.days.join(" ")}|${time.note}` : time.id;
    const group = groups.get(key);
    if (group) group.push(time);
    else groups.set(key, [time]);
  }
  for (const group of groups.values()) group.sort((a, b) => a.starts.localeCompare(b.starts));
  return [...groups.values()];
}

const clock = (value: unknown) => {
  const text = readText(value, 5);
  return parseClockTime(text) === null ? "" : text.padStart(5, "0");
};

/** Reads stored or sent times, dropping what makes no sense. */
export const readTimes = (value: unknown): ServiceTime[] =>
  readRows(value, MOST_TIMES, (row, id) => {
    const days = WEEKDAYS.filter((day) => Array.isArray(row.days) && row.days.includes(day));
    const starts = clock(row.starts);
    const note = readText(row.note, 80);
    return days.length > 0 || starts || note ? { id, days, starts, ends: starts ? clock(row.ends) : "", note } : null;
  });

export const unitOf = (value: unknown): PriceUnit => (PRICE_UNITS.includes(value as PriceUnit) ? (value as PriceUnit) : "");

/** Reads stored or sent prices, dropping what makes no sense. */
export const readPrices = (value: unknown): OtherPrice[] =>
  readRows(value, MOST_PRICES, (row, id) => {
    const label = readText(row.label, 100);
    const minor = typeof row.minor === "number" && Number.isFinite(row.minor) && row.minor >= 0 ? Math.min(Math.round(row.minor), 1e12) : null;
    return label && minor !== null ? { id, label, minor, unit: unitOf(row.unit) } : null;
  });

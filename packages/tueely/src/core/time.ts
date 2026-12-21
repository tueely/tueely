/**
 * Dates and times in the business's timezone. "Today", "6 pm" and "three
 * days ahead" are always worked out here, in the site's timezone, whatever
 * the server's or the visitor's clock says. Plain functions, so they give
 * the same answer in the Worker, the browser and tests.
 *
 * A local date is written "2026-12-24". An instant is milliseconds since
 * 1970 (Date.getTime()).
 */

const MINUTE = 60_000;
const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whether the text is a real calendar date written "2026-12-24". */
export function isLocalDate(text: string): boolean {
  const match = DATE.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The local date at an instant, in the timezone: "2026-12-24". */
export function localDate(instant: Date | number, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutes after local midnight at an instant, in the timezone: 18:30 gives 1110. */
export function localMinutes(instant: Date | number, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return p.hour * 60 + p.minute;
}

/** The date `days` after (or before, when negative) a local date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days)).toISOString().slice(0, 10);
}

/** Whole days from one local date to another: daysBetween("2026-12-24", "2026-12-26") gives 2. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** The day of the week of a local date, Monday first: 0 for Monday … 6 for Sunday. */
export function weekdayIndex(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/**
 * The instant at which the clock in `timeZone` reads `date`, `minutes` after
 * midnight. Minutes past 1440 run into the next day, so a closing time of
 * 1:00 am is (date, 1500). On the night the clocks change, a time that
 * doesn't exist moves forward by the change.
 */
export function zonedTime(date: string, minutes: number, timeZone: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) + minutes * MINUTE;
  const first = offsetMinutes(guess, timeZone);
  const instant = guess - first * MINUTE;
  const second = offsetMinutes(instant, timeZone);
  if (second === first) return instant;
  // Near a change the first guess used the other side's offset. Use this
  // side's when it fits; when neither fits, the time is in the hour that's
  // skipped, and the first answer is the same clock time an hour on.
  const other = guess - second * MINUTE;
  return offsetMinutes(other, timeZone) === second ? other : instant;
}

/** "18:30" from minutes after midnight, wrapping past midnight: 1500 gives "01:00". */
export function clockTime(minutes: number): string {
  const inDay = ((minutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(inDay / 60))}:${pad(inDay % 60)}`;
}

/** Minutes after midnight from "18:30", or null when the text isn't a time from 00:00 to 23:59. */
export function parseClockTime(text: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** How far the timezone is ahead of UTC at an instant, in minutes: -300 for Toronto in winter. */
export function offsetMinutes(instant: Date | number, timeZone: string): number {
  const time = typeof instant === "number" ? instant : instant.getTime();
  const p = zonedParts(time, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(time / 1000) * 1000) / MINUTE);
}

interface ZonedParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

// One formatter per timezone, kept for the life of the Worker: they're slow to create.
const formatters = new Map<string, Intl.DateTimeFormat>();

function zonedParts(instant: Date | number, timeZone: string): ZonedParts {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, format);
  }
  const parts = format.formatToParts(typeof instant === "number" ? new Date(instant) : instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  // Some engines write midnight as "24" even with hourCycle h23.
  return { year: part("year"), month: part("month"), day: part("day"), hour: part("hour") % 24, minute: part("minute"), second: part("second") };
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

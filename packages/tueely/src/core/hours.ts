/**
 * Opening hours. A site writes them in its config, in its own timezone:
 *
 *   hours: {
 *     mon: "closed",
 *     tue: "11:30-14:30, 17:00-22:00",   // two ranges: lunch and dinner
 *     fri: "17:00-01:00",                // past midnight: closes Saturday 1 am
 *     sun: "00:00-24:00",                // all day
 *   }
 *
 * A day that's left out is closed. Everything here is plain functions of the
 * hours, the timezone and the time, so it's the same in the Worker, the
 * browser and tests.
 */
import { addDays, clockTime as clock, localDate, localMinutes, weekdayIndex, zonedTime } from "./time.js";
import type { Translate } from "./vocabulary.js";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** The days of the week, Monday first. */
export const WEEKDAYS: readonly Weekday[] = Object.freeze(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

/** Opening hours as a site writes them in tueely.config.ts. See the top of this file. */
export type OpeningHours = Readonly<Partial<Record<Weekday, string>>>;

export interface TimeRange {
  /** Minutes after midnight when it opens, from 0 to 1439. */
  readonly opens: number;
  /** Minutes after the same midnight when it closes. Above 1440 when it closes after midnight. */
  readonly closes: number;
}

/** Opening hours checked and parsed: every day of the week, each with its ranges in order. */
export type WeeklyHours = Readonly<Record<Weekday, readonly TimeRange[]>>;

/**
 * A date whose hours differ from the usual week: a holiday closure, or
 * shorter hours on Christmas Eve. The owner sets these in the admin.
 */
export interface SpecialDay {
  /** The local date, "2026-12-24". */
  readonly date: string;
  /** That day's openings. Empty when closed all day. */
  readonly ranges: readonly TimeRange[];
  /** Why the hours differ, "Christmas Eve". Empty when there's no reason given. */
  readonly note: string;
}

/** Whether the business is open at a given moment, and when that changes. */
export interface OpenState {
  readonly open: boolean;
  /** While open: the time it closes, "22:00". null when it doesn't close in the coming week. */
  readonly closesAt: string | null;
  /** While closed: when it next opens. inDays is 0 for today, 1 for tomorrow. null when it never opens. */
  readonly opensAt: { readonly inDays: number; readonly day: Weekday; readonly time: string } | null;
}

/** Opening hours in words, ready to show. */
export interface HoursView {
  /** "Opening hours" */
  readonly title: string;
  /** Right now: "Open now", "until 10:00 p.m.". */
  readonly status: HoursStatus;
  /** One row per day, Monday first. */
  readonly week: readonly DayView[];
  /** Dates in the coming weeks whose hours differ from the week above, soonest first. */
  readonly changes: readonly HoursChange[];
}

/** A date whose hours differ from the usual week, in words. */
export interface HoursChange {
  /** "2026-12-24" */
  readonly date: string;
  /** "Thursday, December 24" */
  readonly name: string;
  /** "Closed", or "11:00 a.m. – 3:00 p.m." */
  readonly hours: string;
  readonly lines: readonly string[];
  /** "Christmas Eve", or empty. */
  readonly note: string;
  readonly isToday: boolean;
}

/** One day of the week in words. */
export interface DayView {
  readonly day: Weekday;
  /** "Tuesday" */
  readonly name: string;
  /** The day on one line: "11:30 a.m. – 2:30 p.m., 5:00 p.m. – 10:00 p.m.", "Closed", "Open 24 hours". */
  readonly hours: string;
  /** The same, one opening per line, for narrow spaces: ["11:30 a.m. – 2:30 p.m.", "5:00 p.m. – 10:00 p.m."]. */
  readonly lines: readonly string[];
  readonly isToday: boolean;
}

export interface HoursStatus {
  readonly open: boolean;
  /** "Open now" or "Closed now" */
  readonly label: string;
  /** "until 10:00 p.m.", "opens tomorrow at 11:00 a.m.", or null when there's nothing to add. */
  readonly detail: string | null;
  /** Why today's hours differ from the usual week, "Christmas Eve". Left out on ordinary days. */
  readonly note?: string;
}

const DAY = 24 * 60;
const TIME = /^(\d{1,2}):(\d{2})$/;

/**
 * Checks opening hours and turns them into minutes. Throws a plain
 * explanation for anything it can't read, so a typo in a config fails the
 * build instead of showing wrong hours.
 */
export function parseOpeningHours(hours: OpeningHours): WeeklyHours {
  for (const key of Object.keys(hours)) {
    if (!(WEEKDAYS as readonly string[]).includes(key)) {
      throw new Error(`Opening hours use the days ${WEEKDAYS.join(", ")}, not "${key}".`);
    }
  }
  const week = {} as Record<Weekday, readonly TimeRange[]>;
  for (const day of WEEKDAYS) week[day] = parseDayHours(hours[day] ?? "closed", day);
  return Object.freeze(week);
}

/**
 * One day's hours, written as in the config: "11:30-14:30, 17:00-22:00" or
 * "closed". `what` names the day in the explanation when the text can't be
 * read: "tue", or a date for a special day.
 */
export function parseDayHours(value: string, what: string): readonly TimeRange[] {
  const text = value.trim();
  if (text === "" || text.toLowerCase() === "closed") return Object.freeze([]);
  const ranges = text
    .split(",")
    .map((part) => {
      const ends = part.split("-").map((end) => end.trim());
      if (ends.length !== 2) throw invalid(what, value);
      const opens = minutesOf(ends[0] ?? "", false, what, value);
      let closes = minutesOf(ends[1] ?? "", true, what, value);
      if (closes === opens) {
        throw invalid(what, value, 'A range can\'t open and close at the same time. For all day, write "00:00-24:00".');
      }
      if (closes < opens) closes += DAY; // runs past midnight
      return Object.freeze({ opens, closes });
    })
    .sort((a, b) => a.opens - b.opens);
  ranges.forEach((range, i) => {
    const before = ranges[i - 1];
    if (before && range.opens < before.closes) throw invalid(what, value, "Two of its ranges overlap.");
  });
  return Object.freeze(ranges);
}

/** A day's ranges written back as text: "11:30-14:30, 17:00-22:00", or "closed". The reverse of parseDayHours. */
export function formatDayHours(ranges: readonly TimeRange[]): string {
  if (ranges.length === 0) return "closed";
  return ranges.map((range) => `${clock(range.opens)}-${range.closes === DAY ? "24:00" : clock(range.closes)}`).join(", ");
}

/**
 * Open or closed at `now`, in the business's timezone, and when that next
 * changes. Special days, such as a holiday, replace the usual hours on
 * their date.
 */
export function openStateAt(week: WeeklyHours, timeZone: string, now: Date, special: readonly SpecialDay[] = []): OpenState {
  const today = localDate(now, timeZone);
  const minutesNow = localMinutes(now, timeZone);
  const rangesOn = dayRanges(week, special);

  // Every range from yesterday to a week from today, in minutes from the
  // start of today. Yesterday counts because its last range may run past
  // midnight into today.
  const spans: Array<[number, number]> = [];
  for (let offset = -1; offset <= 7; offset++) {
    for (const range of rangesOn(addDays(today, offset))) {
      spans.push([offset * DAY + range.opens, offset * DAY + range.closes]);
    }
  }
  const merged = mergeSpans(spans);

  const current = merged.find(([start, end]) => start <= minutesNow && minutesNow < end);
  if (current) {
    // Ranges were only collected up to a week ahead, so an opening that
    // reaches the end of them may go on longer: call it "doesn't close".
    return { open: true, closesAt: current[1] >= 8 * DAY ? null : clock(current[1]), opensAt: null };
  }
  const next = merged.find(([start]) => start > minutesNow);
  if (!next) return { open: false, closesAt: null, opensAt: null };
  const inDays = Math.floor(next[0] / DAY);
  return { open: false, closesAt: null, opensAt: { inDays, day: weekdayOf(addDays(today, inDays)), time: clock(next[0]) } };
}

/** An opening, as instants: from `start` to `end`, starting on the local date `date`. */
export interface OpeningSpan {
  readonly date: string;
  /** Milliseconds since 1970. */
  readonly start: number;
  readonly end: number;
}

/**
 * Every opening from the local date `from` for `days` days, as instants, in
 * order, with openings that touch joined into one. The day before `from`
 * is included, because its last range may run past midnight. Ordering and
 * bookings offer times inside these.
 */
export function openingSpans(
  week: WeeklyHours,
  timeZone: string,
  { from, days, special = [] }: { from: string; days: number; special?: readonly SpecialDay[] },
): OpeningSpan[] {
  const rangesOn = dayRanges(week, special);
  const spans: Array<{ date: string; start: number; end: number }> = [];
  for (let offset = -1; offset < days; offset++) {
    const date = addDays(from, offset);
    for (const range of rangesOn(date)) {
      spans.push({ date, start: zonedTime(date, range.opens, timeZone), end: zonedTime(date, range.closes, timeZone) });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const merged: Array<{ date: string; start: number; end: number }> = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  return merged;
}

/** A date's ranges: its special day's when it has one, else its weekday's. */
function dayRanges(week: WeeklyHours, special: readonly SpecialDay[]): (date: string) => readonly TimeRange[] {
  const byDate = new Map(special.map((day) => [day.date, day.ranges]));
  return (date) => byDate.get(date) ?? week[weekdayOf(date)];
}

function mergeSpans(spans: Array<[number, number]>): Array<[number, number]> {
  spans.sort((a, b) => a[0] - b[0]);
  // Ranges that touch are one opening: Friday "17:00-24:00" and Saturday "00:00-02:00".
  const merged: Array<[number, number]> = [];
  for (const [start, end] of spans) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/**
 * Opening hours in the site's words and locale, as `now` sees them. The
 * Worker builds this for each request, so the page shows the status at the
 * moment it was served. Special days change the status on their date and
 * are listed in `changes` for the next four weeks.
 */
export function describeHours(
  week: WeeklyHours,
  { timeZone, locale, t, now, special = [] }: { timeZone: string; locale: string; t: Translate; now: Date; special?: readonly SpecialDay[] },
): HoursView {
  const status = openStateAt(week, timeZone, now, special);
  const todayDate = localDate(now, timeZone);
  const today = weekdayOf(todayDate);
  const time = (value: string) => formatTime(value, locale);

  let detail: string | null = null;
  if (status.open && status.closesAt) detail = t("core.until", { time: time(status.closesAt) });
  if (!status.open && status.opensAt) {
    const { inDays, day, time: opens } = status.opensAt;
    if (inDays === 0) detail = t("core.opensToday", { time: time(opens) });
    else if (inDays === 1) detail = t("core.opensTomorrow", { time: time(opens) });
    else detail = t("core.opensOn", { day: weekdayName(day, locale), time: time(opens) });
  }
  const todayNote = special.find((day) => day.date === todayDate)?.note;
  const last = addDays(todayDate, 27);

  return {
    title: t("core.hours"),
    status: {
      open: status.open,
      label: t(status.open ? "core.openNow" : "core.closedNow"),
      detail,
      ...(todayNote ? { note: todayNote } : {}),
    },
    week: WEEKDAYS.map((day) => {
      const lines = describeDay(week[day], locale, t);
      return { day, name: weekdayName(day, locale), hours: lines.join(", "), lines, isToday: day === today };
    }),
    changes: special
      .filter((day) => day.date >= todayDate && day.date <= last)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => {
        const lines = describeDay(day.ranges, locale, t);
        return { date: day.date, name: formatDate(day.date, locale), hours: lines.join(", "), lines, note: day.note, isToday: day.date === todayDate };
      }),
  };
}

/** A local date in the locale's words: formatDate("2026-12-24", "en-CA") gives "Thursday, December 24". */
export function formatDate(date: string, locale: string): string {
  return dateFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** "22:00" in the locale's own style: "10:00 p.m." in en-CA, "22:00" in fr-CA. */
export function formatTime(time: string, locale: string): string {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return dateFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, 0, 1, hours, minutes)),
  );
}

/** The day's full name in the locale: weekdayName("tue", "en-CA") gives "Tuesday". */
export function weekdayName(day: Weekday, locale: string): string {
  // 1 January 2024 was a Monday.
  return dateFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(day))));
}

function describeDay(ranges: readonly TimeRange[], locale: string, t: Translate): string[] {
  if (ranges.length === 0) return [t("core.closed")];
  if (ranges.length === 1 && ranges[0]?.opens === 0 && ranges[0].closes === DAY) return [t("core.openAllDay")];
  return ranges.map((range) => `${formatTime(clock(range.opens), locale)} – ${formatTime(clock(range.closes), locale)}`);
}

// Formatters are slow to create and a Worker serves many requests, so each
// locale and set of options gets one, kept for the life of the Worker.
const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(options)}`;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, format);
  }
  return format;
}

/** The weekday of a local date: weekdayOf("2026-12-24") gives "thu". */
export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[weekdayIndex(date)] as Weekday;
}

function minutesOf(text: string, isClosing: boolean, day: string, value: string): number {
  const match = TIME.exec(text);
  const hours = Number(match?.[1]);
  const minutes = Number(match?.[2]);
  const valid = match && minutes <= 59 && (hours <= 23 || (hours === 24 && minutes === 0 && isClosing));
  if (!valid) throw invalid(day, value);
  return hours * 60 + minutes;
}

function invalid(day: string, value: string, why = ""): Error {
  return new Error(
    `Opening hours for "${day}" must look like "11:00-22:00", "11:30-14:30, 17:00-22:00" or "closed", not ${JSON.stringify(value)}.${why ? ` ${why}` : ""}`,
  );
}

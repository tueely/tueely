/**
 * The program of a week, read from what somebody posts about it: "Monday -
 * 8:30pm", and under that what's on. A channel posts it once and pins it, and
 * the site has it on the page with what's live without anybody writing it a
 * second time. See times.ts.
 *
 * It knows the days in the site's own language, English, French and Arabic.
 * A time has to be clear. "8:30" is half past eight in the morning where
 * people count to 24, but where they say "am" and "pm" it could be either,
 * and "8pm GMT" isn't a time in Toronto. Then nothing is read at all: a wrong
 * time is worse than none.
 */
import { clockTime, dateFormat, markdownText, offsetMinutes, WEEKDAYS, weekdayName } from "../../core/index.js";
import { lettersOf, splitName } from "./series.js";

/** Where the business is, and the language of its site. */
export interface ProgramPlace {
  readonly locale: string;
  readonly timezone: string;
}

export interface ProgramTime {
  /** 0 is Monday and 6 is Sunday. */
  readonly weekday: number;
  /** "20:30", where the business is. */
  readonly startsAt: string;
  readonly title: string;
  /** Who it's by, and what else is said about it. */
  readonly text: string;
}

export interface Program {
  readonly times: readonly ProgramTime[];
  /** What else was written with it, such as when it starts again. In markdown. */
  readonly rest: string;
}

const LANGUAGES = ["en", "fr", "ar"];
const YEAR = [...Array(12).keys()].map((month) => new Date(Date.UTC(2026, month, 15)));
/** Letters that are written more than one way. */
const EITHER: Readonly<Record<string, string>> = { ا: "[اأإآ]", أ: "[اأإآ]", إ: "[اأإآ]", آ: "[اأإآ]", ة: "[ةه]", ى: "[ىي]", ي: "[ىي]" };

/** A name as a pattern that also finds it without its accents. */
const anyWay = (name: string) =>
  [...name.normalize("NFC")]
    .map((letter) => {
      const plain = letter.normalize("NFD").replace(/\p{M}/gu, "");
      return `${EITHER[letter] ?? (plain !== letter && plain ? `[${letter}${plain}]` : letter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))}\\p{M}*`;
    })
    .join("");
/** Any of these names, the longest first. */
const oneOf = (names: Iterable<string>) => [...new Set(names)].sort((a, b) => b.length - a.length).map(anyWay).join("|");

/** What people also call a day, besides its whole name. */
const SHORT = ["mon", "tues?", "weds?", "thu(?:rs?)?", "fri", "sat", "sun"];

/** How the days and the months are written in one language, and what the clock there is called. */
interface Reading {
  readonly isTwelve: boolean;
  /** A day's name right here, in a group of its own for each of the seven. */
  readonly day: RegExp;
  /** A day of the year at the start: "8 June", "June 8". */
  readonly date: RegExp;
  /** Whose clock a time is by, right after it. Short names only count in capitals: "EST". */
  readonly zones: readonly RegExp[];
  readonly isOwnZone: (name: string) => boolean;
}

const OTHER_ZONES = "EST EDT ET CST CDT CT MST MDT MT PST PDT PT AST ADT GMT UTC BST IST CET CEST EET EEST MSK PKT GST SGT AEST AEDT".split(" ");
const OTHER_CLOCKS = "Eastern Central Mountain Pacific Atlantic UK London Gulf Dubai Makkah Mecca Saudi Cairo Egypt Pakistan India".split(" ").map((place) => `${place} time`);

/** What the business's own time is called: "EST", "ET", "Eastern Time", "Toronto time", "GMT-5". */
function ownZones({ locale, timezone }: ProgramPlace): string[] {
  const names = new Set<string>();
  for (const at of [YEAR[0]!, YEAR[6]!]) {
    const offset = offsetMinutes(at, timezone);
    const hours = `${offset < 0 ? "-" : "+"}${Math.trunc(Math.abs(offset) / 60)}${offset % 60 ? `:${Math.abs(offset % 60)}` : ""}`;
    names.add(`GMT${hours}`).add(`UTC${hours}`);
    for (const language of ["en-US", locale])
      for (const timeZoneName of ["short", "long", "shortGeneric", "longGeneric"] as const) names.add(dateFormat(language, { timeZone: timezone, timeZoneName }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? "");
  }
  const initials = [...names].filter((name) => /^(?:\p{L}+ ){2,}Time$/u.test(name)).map((name) => name.replace(/(\p{L})\p{L}* ?/gu, "$1"));
  return [...names, ...initials, `${timezone.split("/").at(-1)!.replaceAll("_", " ")} time`].filter(Boolean);
}

const plainZone = (name: string) => name.toLowerCase().replace(/\s+(?:standard|daylight|summer)(?=\s)/g, "").replace(/\s/g, "");
const readings = new Map<string, Reading>();

function readingFor(place: ProgramPlace): Reading {
  const key = `${place.locale} ${place.timezone}`;
  let known = readings.get(key);
  if (!known) {
    const languages = [place.locale, ...LANGUAGES];
    const months = oneOf(languages.flatMap((language) => (["long", "short"] as const).flatMap((month) => YEAR.map((at) => dateFormat(language, { month, calendar: "gregory", timeZone: "UTC" }).format(at).replace(/\.$/, "")))));
    const own = ownZones(place);
    const isOwn = new Set(own.map(plainZone));
    const zones = (names: string[], flags: string) => new RegExp(`\\s*[([]?\\s*((?:${oneOf(names)})(?:\\s?[+-]\\s?\\d{1,2}(?::\\d{2})?)?)(?![\\p{L}\\p{N}])\\s*[)\\]]?`, flags);
    const isLong = (name: string) => /\p{L}{4}/u.test(name);
    known = {
      isTwelve: dateFormat(place.locale, { hour: "numeric" }).resolvedOptions().hour12 === true,
      day: new RegExp(`(?:${WEEKDAYS.map((day, index) => `((?:${oneOf(languages.map((language) => weekdayName(day, language)))})s?|${SHORT[index]})`).join("|")})(?![\\p{L}\\p{M}])\\.?`, "iuy"),
      date: new RegExp(`^[\\s:;,،.\\-–—|(]*(?:\\d{1,2}\\s*[/.-]\\s*\\d{1,2}(?!\\p{L})|\\d{1,2}(?:st|nd|rd|th|er|e)?\\s+(?:of\\s+|de\\s+)?(?:${months})(?![\\p{L}\\p{M}])|(?:${months})\\.?\\s+\\d{1,2}(?!\\d))`, "iu"),
      zones: [zones([...own, ...OTHER_ZONES].filter((name) => !isLong(name)), "uy"), zones([...own, ...OTHER_CLOCKS].filter(isLong), "iuy")],
      isOwnZone: (name) => isOwn.has(plainZone(name)),
    };
    readings.set(key, known);
  }
  return known;
}

const HALF = "(?:(a\\.?\\s?m\\b\\.?|ص(?:باح[اً]*)?)|(p\\.?\\s?m\\b\\.?|م(?:ساء[اً]*)?|ظهر[اً]*|عصر[اً]*)|(ليل[اً]*))(?![\\p{L}\\p{M}])";
const CLOCK = "(\\d{1,2})(?:\\s?([:.h])\\s?(\\d{2})|(\\s?h)(?!\\p{L}))?";
/** One time: its hour, what's between, its minutes, an "h" by itself, and which half of the day. */
const TIME = new RegExp(`(?<![\\d:.])${CLOCK}\\s*(?:${HALF})?(?![\\d\\p{L}])`, "iuy");
/** The end of one that's said from when to when. */
const UNTIL = new RegExp(`\\s*(?:-|–|—|to|till|until|à|au|jusqu['’]à|[إا]لى|حتى)\\s*${CLOCK}\\s*(?:${HALF})?(?![\\d\\p{L}])`, "iuy");
/** What goes between a day, a time and what's on. */
const BETWEEN = /(?:[^\p{L}\p{N}(]+|\((?=\s*\p{N})|(?:every|each|on|at|from|to|through|and|les?|chaque|tous|du?|de|dès|aux?|à|et|يوم|كل|و|من|[إا]لى|حتى|الساعة|في)(?![\p{L}\p{M}]))+/iuy;
const RANGE = /^\s*(?:-|–|—|to|through|au?|à|[إا]لى|حتى)\s*$/iu;
/** What goes with a day that's named in the middle of a line. */
const EVERY = "(?:every|each|on|le|les|chaque|يوم|كل)";
const EVERY_LAST = new RegExp(`\\s${EVERY}\\s*$`, "iu");
const NAMED = new RegExp(`(?<=[:–—\\-|,،(]\\s*(?:${EVERY}\\s+)?)\\p{L}+`, "giu");
/** A post with the times of a week says that it is one. */
const SAYS_SO = /program|schedule|timetable|week|every|horaire|semaine|hebdo|chaque|tous les|برنامج|جدول|[أا]سبوع|مواعيد/iu;

const latinDigits = (text: string) => text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) - (digit >= "۰" ? 0x06f0 : 0x0660)));

type Half = "am" | "pm" | "night" | null;
const halfOf = (am: string | undefined, pm: string | undefined, night: string | undefined): Half => (am ? "am" : pm ? "pm" : night ? "night" : null);

/** Minutes after midnight. Null when it isn't a time, and "unclear" when it could be either half of the day. */
function minutesOf(hour: number, minute: number, half: Half, isTwelve: boolean): number | "unclear" | null {
  if (minute > 59 || hour > 23 || (half && hour > 12)) return null;
  if (half === "am") return (hour % 12) * 60 + minute;
  if (half === "pm") return ((hour % 12) + 12) * 60 + minute;
  // Nine at night, and one at night.
  if (half === "night") return ((hour % 12) + (hour >= 6 && hour < 12 ? 12 : 0)) * 60 + minute;
  return isTwelve && hour > 0 && hour < 13 ? "unclear" : hour * 60 + minute;
}

/** The time right here, and where it ends. A number is one when something says so: minutes, "h", or a half of the day. */
function timeAt(line: string, at: number, isTwelve: boolean): { readonly at: string; readonly end: number } | null {
  TIME.lastIndex = at;
  const time = TIME.exec(line);
  if (!time) return null;
  const [, hour, mark, minute, isHour, ...halves] = time;
  UNTIL.lastIndex = TIME.lastIndex;
  const until = UNTIL.exec(line);
  const ends = until ? halfOf(until[5], until[6], until[7]) : null;
  let half = halfOf(halves[0], halves[1], halves[2]);
  if (!half && !ends && isHour === undefined && (minute === undefined || mark === ".")) return null;
  if (!half && ends) {
    // "6 to 7 pm" is all in the evening, and "11 to 1 pm" isn't.
    const [begins, stops] = [minutesOf(Number(hour), Number(minute ?? 0), ends, isTwelve), minutesOf(Number(until![1]), Number(until![3] ?? 0), ends, isTwelve)];
    half = typeof begins === "number" && typeof stops === "number" && begins > stops ? (ends === "am" ? "pm" : "am") : ends;
  }
  const minutes = minutesOf(Number(hour), Number(minute ?? 0), half, isTwelve);
  if (minutes === null) return null;
  return { at: minutes === "unclear" ? minutes : clockTime(minutes), end: until && (ends || until[3] || until[4]) ? UNTIL.lastIndex : TIME.lastIndex };
}

interface Head {
  readonly days: readonly number[];
  /** "unclear" for one that could be another. */
  readonly times: readonly string[];
  /** What comes after them on the line. */
  readonly after: string;
}

/** The days and times a line has from this place on, one after another. */
function headAt(line: string, start: number, { isTwelve, day: dayName, zones, isOwnZone }: Reading): Head {
  const days: { readonly day: number; readonly isTo: boolean }[] = [];
  const times: string[] = [];
  let isElsewhere = false;
  let end = start;
  for (let at = start; ; at = end) {
    BETWEEN.lastIndex = at;
    const between = BETWEEN.exec(line)?.[0] ?? "";
    dayName.lastIndex = at + between.length;
    const day = dayName.exec(line);
    if (day) {
      days.push({ day: day.slice(1).findIndex((name) => name !== undefined), isTo: times.length === 0 && RANGE.test(between) });
      end = dayName.lastIndex;
      continue;
    }
    const time = timeAt(line, at + between.length, isTwelve);
    if (!time) break;
    end = time.end;
    const zone = zones.flatMap((pattern) => {
      pattern.lastIndex = time.end;
      const found = pattern.exec(line);
      return found ? [{ name: found[1]!, end: pattern.lastIndex }] : [];
    })[0];
    if (zone) end = zone.end;
    if (!zone || isOwnZone(zone.name)) times.push(time.at);
    else isElsewhere = true;
  }
  // "Monday to Thursday" is four days, and "Monday - Wednesday - Friday" is three.
  const isList = days.some((entry, index) => entry.isTo && days[index + 1]?.isTo);
  const all = days.flatMap(({ day, isTo }, index) => {
    const from = days[index - 1]?.day;
    if (!isTo || isList || from === undefined || from === day) return [day];
    return Array.from({ length: (day - from + 7) % 7 }, (_, step) => (from + 1 + step) % 7);
  });
  return { days: [...new Set(all)], times: times.length === 0 && isElsewhere ? ["unclear"] : [...new Set(times)], after: line.slice(end) };
}

const trimmed = (text: string) => text.replace(/^[\s:;,،.\-–—|/)]+|[\s:;,،\-–—|/(]+$/gu, "").trim();

interface Row {
  readonly days: readonly number[];
  readonly times: readonly string[];
  /** What's on, when it's on the same line. */
  readonly title: string;
}

/** A line that says when something is every week, or null. One with a date in it is about that day only. */
function readRow(line: string, reading: Reading): Row | null {
  const head = headAt(line, 0, reading);
  if (reading.date.test(head.after)) return null;
  const title = trimmed(head.after);
  if (head.days.length > 0 && head.times.length === 0 && title) {
    // "Monday: Bread at home, 8:30pm"
    const from = line.length - head.after.length;
    for (const { index } of line.slice(from).matchAll(/(?<=[\s,،(@])\d{1,2}/gu)) {
      const last = headAt(line, from + index, reading);
      const between = trimmed(line.slice(from, from + index).replace(/\s(?:at|@|à|الساعة)\s*$/iu, ""));
      if (last.times.length > 0 && !trimmed(last.after)) return /\p{L}/u.test(between) ? { days: head.days, times: last.times, title: between } : null;
    }
    return null;
  }
  if (head.days.length > 0 || head.times.length > 0) return { ...head, title };
  // "Bread at home: Mondays at 8:30pm", with nothing after it, or it's a sentence somebody wrote.
  for (const { index } of line.matchAll(NAMED)) {
    const tail = headAt(line, index, reading);
    const before = trimmed(line.slice(0, index).replace(EVERY_LAST, ""));
    if (tail.days.length > 0 && tail.times.length > 0 && !trimmed(tail.after) && before && before.length <= 100) return { ...tail, title: before };
  }
  return null;
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * The program in a text, or null when there isn't one, or its times aren't
 * clear. Somebody who writes "Monday 8pm" and "Friday 6pm" may only be
 * talking about this week: it's a program with three times in it, with two
 * when it says so, and with one when it's `pinned` to the top of the channel.
 */
export function readProgram(text: string, place: ProgramPlace, { pinned = false }: { readonly pinned?: boolean } = {}): Program | null {
  const reading = readingFor(place);
  const isOurs = lettersOf(place.locale);
  const lines = text.split("\n");
  const plain = lines.map((line) => latinDigits(markdownText(line).trim()));
  const nextLine = (at: number) => plain.findIndex((line, index) => index > at && line !== "");
  const times: ProgramTime[] = [];
  const used = new Set<number>();
  let heading: readonly number[] = [];
  for (let at = 0; at < plain.length; at++) {
    const row = plain[at] ? readRow(plain[at]!, reading) : null;
    if (!row) continue;
    if (row.times.length === 0) {
      // A day on a line of its own, with its times under it.
      const next = nextLine(at);
      if (row.title || next === -1 || readRow(plain[next]!, reading)?.days.length !== 0) continue;
      heading = row.days;
      used.add(at);
      continue;
    }
    if (row.times.includes("unclear")) return null;
    const days = row.days.length > 0 ? row.days : heading;
    if (days.length === 0) continue;
    if (row.days.length > 0) heading = [];
    // What's on: the rest of the line, or what's under it, up to an empty line or the next day.
    const said = row.title ? [row.title] : [];
    let under = row.title ? at + 1 : Math.max(at + 1, nextLine(at));
    for (; plain[under] && !readRow(plain[under]!, reading) && (said.length === 0 || headAt(plain[under]!, 0, reading).days.length === 0); under++) {
      said.push(markdownText(lines[under]!).trim());
      used.add(under);
    }
    const ours = said.filter(isOurs);
    const [name, ...more] = ours.length > 0 ? ours : said;
    if (!name) continue;
    used.add(at);
    const { title, about } = splitName(name);
    const words = [about, ...(ours.length > 0 ? more : [])].filter(Boolean).map((part, index, { length }) => upperFirst(index < length - 1 ? part.replace(/[\s.,;،]+$/u, "") : part));
    for (const weekday of days) for (const startsAt of row.times) times.push({ weekday, startsAt, title: title.slice(0, 160), text: words.join(". ").slice(0, 300) });
    at = under - 1;
  }
  if (new Set(times.map((time) => `${time.weekday} ${time.startsAt}`)).size < (pinned ? 1 : SAYS_SO.test(text) ? 2 : 3)) return null;
  // "Weekly program:" says what comes after it, and nothing by itself.
  const above = plain.findLastIndex((line, index) => index < Math.min(...used) && line !== "");
  if (above >= 0 && (plain[above]!.endsWith(":") || (plain[above]!.length <= 60 && !/[.!?؟]$/u.test(plain[above]!)))) used.add(above);
  const rest = lines
    .map((line, index) => (used.has(index) ? "" : line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { times: times.sort((a, b) => a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt)), rest };
}

/** Whether a text names a day of the week, by its whole name: a "sun" can be in the sky. */
export function namesDay(text: string, place: ProgramPlace): boolean {
  const { day } = readingFor(place);
  return [...text.matchAll(/\p{L}{4,}/gu)].some(({ index }) => {
    day.lastIndex = index;
    return day.test(text);
  });
}

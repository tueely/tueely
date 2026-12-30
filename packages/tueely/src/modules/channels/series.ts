/**
 * What a recording is part of, read from what it's called. Whoever gives a
 * class for weeks names each one after it: "The third lesson of Bread at
 * home", "Lesson (3) of Bread at home", "Bread at home (3)", "الدرس الثالث من
 * الخبز في البيت". That's enough to put them together in a playlist by
 * itself, and to call them "Lesson 3" in there. See lists.ts.
 *
 * It knows how that's said in English, French and Arabic, and a number in
 * brackets at the end in any language.
 */
import { markdownText, searchable } from "../../core/index.js";

/** Where a recording comes in what it's part of. */
export interface Place {
  /** What it's part of, as it's written there: "Bread at home". */
  readonly name: string;
  readonly number: number;
  /** The second of two about the same number, and so on. */
  readonly part: number | null;
  /** What comes after its number, when the name of the whole is in front of it: "Bread at home, lesson 3: Kneading". */
  readonly topic: string;
  /** It's said to be a part, not a lesson: one talk in two pieces is called that too. */
  readonly isPart: boolean;
}

const DIGITS = "[\\d٠-٩۰-۹]{1,3}";
/** "3", "٣" or "۳", and how many there are in all: "3 of 12", "3/12". */
const NUMBER = `(${DIGITS})(?:\\s*(?:/|of|sur|de|من)\\s*${DIGITS})?(?![\\p{L}\\d])`;
const numberIn = (digits: string) => Number([...digits].map((digit) => (digit >= "۰" ? digit.charCodeAt(0) - 0x06f0 : digit >= "٠" ? digit.charCodeAt(0) - 0x0660 : digit)).join(""));

const EN_ONES = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth"];
const EN_TENS = [
  ["twentieth", "twenty"],
  ["thirtieth", "thirty"],
  ["fortieth", "forty"],
  ["fiftieth", "fifty"],
] as const;
const FR_ONES = ["premi(?:er|ère)", "(?:deuxième|seconde?)", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième", "onzième", "douzième", "treizième", "quatorzième", "quinzième", "seizième", "dix-septième", "dix-huitième", "dix-neuvième", "vingtième"];
const AR_ONES = ["ال[أا]ول[ىي]?", "الثانية?", "الثالثة?", "الرابعة?", "الخامسة?", "السادسة?", "السابعة?", "الثامنة?", "التاسعة?", "العاشرة?"];
const AR_TEENS = ["الحادية?", ...AR_ONES.slice(1, 9)];
const AR_TENS = ["العشر", "الثلاث", "ال[أا]ربع", "الخمس"];

/** Each number as a word, from the longest: "twenty-first" before "first", "الثاني عشر" before "الثاني". */
const ORDINALS: Readonly<Record<"en" | "fr" | "ar", readonly (readonly [words: string, number: number])[]>> = {
  en: [
    ...EN_TENS.flatMap(([, tens], index) => EN_ONES.slice(0, 9).map((one, at) => [`${tens}[\\s-]?${one}`, (index + 2) * 10 + at + 1] as const)),
    ...EN_TENS.map(([word], index) => [word, (index + 2) * 10] as const),
    ...EN_ONES.map((word, at) => [word, at + 1] as const).reverse(),
  ],
  fr: FR_ONES.map((word, at) => [word, at + 1] as const).reverse(),
  ar: [
    ...AR_TENS.flatMap((tens, index) => AR_TEENS.map((one, at) => [`${one}\\s+و${tens}[وي]ن`, (index + 2) * 10 + at + 1] as const)),
    ...AR_TENS.map((tens, index) => [`${tens}[وي]ن`, (index + 2) * 10] as const),
    ...AR_TEENS.map((one, at) => [`${one}\\s+عشرة?`, at + 11] as const),
    ...AR_ONES.map((word, at) => [word, at + 1] as const).reverse(),
  ],
};
const said = (language: keyof typeof ORDINALS) => `(${ORDINALS[language].map(([words]) => words).join("|")})`;
const ordinalIn = (language: keyof typeof ORDINALS, words: string) => ORDINALS[language].find(([pattern]) => new RegExp(`^(?:${pattern})$`, "iu").test(words))?.[1] ?? null;

const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const LESSON = "(?:lessons?|class|sessions?|lectures?|episodes?|talks?|sittings?|days?|weeks?|chapters?|units?|modules?|dars|ders)";
const LEÇON = "(?:leçons?|cours|séances?|conférences?|épisodes?|jours?|semaines?|chapitres?)";
const DARS = "(?:ال)?(?:درس|مجلس|حلقة|محاضرة|لقاء|فصل|باب|يوم|[أا]سبوع)";
const PART = "(?:parts?|pt\\.?|parties?|(?:ال)?(?:جزء|قسم))";
const LAST = "(?:\\s+(?:and|&)\\s+(?:the\\s+)?last(?:\\s+one)?|\\s+et\\s+derni(?:er|ère)|\\s+و\\s*(?:هو\\s+)?ال[أا]خيرة?)?";
const COUNTED = `\\s*(?:no\\.?|number|n°|numéro|رقم|#)?\\s*[([]?\\s*${NUMBER}\\s*[)\\]]?${LAST}`;

const pattern = (text: string) => new RegExp(text, "iu");
/** How a number is said, and how to read it, the surest first. */
const WAYS: readonly (readonly [form: RegExp, read: (match: RegExpExecArray) => number | null])[] = [
  [pattern(`${START}(?:the\\s+)?${said("en")}${LAST}\\s+${LESSON}${END}`), (match) => ordinalIn("en", match[1]!)],
  [pattern(`${START}(?:the\\s+)?(\\d{1,3})(?:st|nd|rd|th)${LAST}\\s+${LESSON}${END}`), (match) => Number(match[1])],
  [pattern(`${START}(?:l[ae]\\s+)?${said("fr")}${LAST}\\s+${LEÇON}${END}`), (match) => ordinalIn("fr", match[1]!)],
  [pattern(`${START}(?:l[ae]\\s+)?(\\d{1,3})(?:ère|ème|er|re|e)${LAST}\\s+${LEÇON}${END}`), (match) => Number(match[1])],
  [pattern(`${START}${DARS}\\s+${said("ar")}${LAST}${END}`), (match) => ordinalIn("ar", match[1]!)],
  [pattern(`${START}(?:${LESSON}|${LEÇON}|${DARS})${COUNTED}`), (match) => numberIn(match[1]!)],
  [pattern(`\\s[([]\\s*#?${NUMBER}\\s*[)\\]]\\s*$`), (match) => numberIn(match[1]!)],
  [pattern(`\\s#\\s*${NUMBER}\\s*$`), (match) => numberIn(match[1]!)],
  [pattern(`\\s*(?:\\s[-–—]\\s|[:,،]\\s)\\s*${NUMBER}\\s*$`), (match) => numberIn(match[1]!)],
];
const IN_PARTS = [pattern(`[([]\\s*${PART}${COUNTED}\\s*[)\\]]?`), pattern(`${START}${PART}${COUNTED}`)];

/** What's left at either end of a name once its number is out of it: "of", "on", a colon, a dash. */
const LEFT = /^(?:[\s:;,،.\-–—|/]+|(?:of|on|from|in|about|sur|du|des|de|من|في|عن|على)\s+|d['’])+/iu;
const RIGHT = /[\s:;,،\-–—|/([]+$/u;
const tidy = (text: string) => text.replace(/\s+/g, " ").replace(LEFT, "").replace(RIGHT, "").trim();

/** Where a recording comes in what it's part of, or null when its name doesn't say. */
export function readPlace(title: string): Place | null {
  let rest = title.trim();
  let part: number | null = null;
  for (const form of IN_PARTS) {
    const match = form.exec(rest);
    if (!match) continue;
    part = numberIn(match[1]!);
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`.trim();
    break;
  }
  for (const [form, read] of WAYS) {
    const match = form.exec(rest);
    const number = match ? read(match) : null;
    if (!match || number === null) continue;
    const [before, after] = [tidy(rest.slice(0, match.index)), tidy(rest.slice(match.index + match[0].length))];
    const name = before || after;
    return name ? { name, number, part, topic: before ? after : "", isPart: false } : null;
  }
  const name = tidy(rest);
  return part !== null && name ? { name, number: part, part: null, topic: "", isPart: true } : null;
}

/** Text to compare names with: only its letters and digits, whatever their case and accents, a space between words. */
export const foldName = (text: string): string =>
  searchable(text)
    .replace(/['`´ʿʾـ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const ARTICLE = /^(?:the|an?|l[ae]s?|une?) (?=\S)/;

/** Whether a name has these words in it, all of them, one after another. */
export function hasWords(title: string, words: string): boolean {
  const wanted = foldName(words).replace(ARTICLE, "");
  return wanted !== "" && ` ${foldName(title)} `.includes(` ${wanted} `);
}

/** A name, and what's said about it after a dash, in brackets or after "by": who wrote the book, most of the time. */
export function splitName(name: string): { readonly title: string; readonly about: string } {
  const at = /\s+[-–—|]\s+|\s+(?=(?:by|par)\s)/iu.exec(name);
  const [front, back] = at && at.index > 0 ? [name.slice(0, at.index), name.slice(at.index + at[0].length)] : [name, ""];
  const bracket = /\s*\(([^()]*)\)\s*$/u.exec(front);
  const title = tidy(bracket && bracket.index > 0 ? front.slice(0, bracket.index) : front);
  return { title: title.charAt(0).toLocaleUpperCase() + title.slice(1), about: [bracket && bracket.index > 0 ? bracket[1]! : "", back].filter(Boolean).join(". ").trim() };
}

/** The letter a name goes by, past "The", "Al-" and the like. */
export function initialOf(name: string): string {
  const plain = name.trim().replace(/^(?:al|a[nrstzd]|ash|ath|adh|el)-(?=[^\p{L}]?\p{L})/iu, "");
  const [letter = ""] = foldName(plain).replace(ARTICLE, "").replace(/^ال(?=\p{L}{2})/u, "");
  return letter.toLocaleUpperCase();
}

/** The same for every recording of a series, however each one writes what comes with its name. */
export const seriesKey = (name: string): string => foldName(splitName(name).title).replace(ARTICLE, "");

/** A series with what a recording is about after it: "Bread at home: kneading". Null when there's no more in it than a name. */
function withTopic(name: string): { readonly key: string; readonly topic: string } | null {
  const at = /\s*[:–—]\s+|\s+-\s+/u.exec(name);
  return at && at.index > 0 ? { key: seriesKey(name.slice(0, at.index)), topic: tidy(name.slice(at.index + at[0].length)) } : null;
}

function grouped<T>(entries: readonly T[], by: (entry: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const entry of entries) groups.set(by(entry), [...(groups.get(by(entry)) ?? []), entry]);
  return groups;
}

export interface Series {
  readonly key: string;
  /** As the first of them has it. */
  readonly name: string;
  readonly ids: readonly string[];
}

/**
 * The series among some recordings, each with those that are in it. Lessons
 * are one from the second, and parts from the third: a talk that was too
 * long for one recording has two parts.
 */
export function findSeries(recordings: readonly { readonly id: string; readonly title: string }[]): Series[] {
  const placed = recordings.flatMap(({ id, title }) => {
    const place = readPlace(title);
    return place ? [{ id, place, key: seriesKey(place.name), short: withTopic(place.name) }] : [];
  });
  const isEnough = (group: typeof placed) => group.length > (group.every(({ place }) => place.isPart) ? 2 : 1);
  const found = new Map<string, { name: string; ids: string[] }>();
  for (const [key, group] of grouped(placed, (entry) => entry.key)) if (key && isEnough(group)) found.set(key, { name: group[0]!.place.name, ids: group.map((entry) => entry.id) });
  // "Lesson 3 of Bread at home: kneading" is one of Bread at home. Two with the same number aren't: "The explanation of the book: …" can be of any book.
  const taken = new Set([...found.values()].flatMap((entry) => entry.ids));
  const rest = placed.filter((entry) => entry.short?.key && !taken.has(entry.id));
  for (const [key, group] of grouped(rest, (entry) => entry.short!.key)) {
    const numbers = new Set(group.map(({ place }) => `${place.number}/${place.part ?? ""}`));
    const known = found.get(key);
    if (known) known.ids.push(...group.map((entry) => entry.id));
    else if (group.length > 2 && numbers.size === group.length) found.set(key, { name: group[0]!.place.name.replace(/\s*(?:[:–—]|\s-)\s.*$/u, ""), ids: group.map((entry) => entry.id) });
  }
  return [...found].map(([key, entry]) => ({ key, ...entry }));
}

/** What most of a list's recordings are part of, or empty when they aren't one series: then each has a name of its own. */
export function seriesOf(titles: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const title of titles) {
    const name = readPlace(title)?.name;
    for (const key of name ? new Set([seriesKey(name), withTopic(name)?.key ?? ""]) : []) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [most] = [...counts].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  return most && most[1] > titles.length / 2 ? most[0] : "";
}

/** Where a recording comes in a list that's this series, or null when it has a name of its own there. */
export function placeIn(title: string, series: string): { readonly number: number; readonly part: number | null; readonly topic: string } | null {
  const place = series ? readPlace(title) : null;
  if (!place) return null;
  if (seriesKey(place.name) === series) return { number: place.number, part: place.part, topic: place.topic };
  const short = withTopic(place.name);
  return short?.key === series ? { number: place.number, part: place.part, topic: short.topic } : null;
}

const SCRIPTS: Readonly<Record<string, string>> = { Hans: "Hani", Hant: "Hani", Kore: "Hang", Jpan: "Hira" };

/** Tells a line in the letters a language is written in from one in others. */
export function lettersOf(locale: string): (line: string) => boolean {
  const script = new Intl.Locale(locale).maximize().script ?? "Latn";
  const letters = new RegExp(`\\p{Script=${SCRIPTS[script] ?? script}}`, "gu");
  return (line) => (line.match(letters)?.length ?? 0) * 2 > (line.match(/\p{L}/gu)?.length ?? 0);
}

/** A name isn't longer than this. */
const LONGEST = 200;

/**
 * The name in what's written with a recording, and the rest of it. In a place
 * with two languages people write it in both, one under the other: then it's
 * the one in the site's own letters. Null when nothing in it is short enough
 * to be a name.
 */
export function nameIn(text: string, locale: string): { readonly title: string; readonly text: string } | null {
  const lines = text.split("\n");
  const plain = lines.map((line) => markdownText(line).trim());
  const isOurs = lettersOf(locale);
  const ours = plain.findIndex((line) => line !== "" && isOurs(line));
  const at = ours === -1 ? plain.findIndex(Boolean) : ours;
  if (at === -1) return null;
  // "About the book:", with its name on the next line.
  const next = plain[at]!.endsWith(":") && plain[at + 1] && isOurs(plain[at + 1]!) === isOurs(plain[at]!) ? 1 : 0;
  const title = plain.slice(at, at + next + 1).join(" ");
  if (title.length > LONGEST) return null;
  return {
    title,
    text: lines
      .toSpliced(at, next + 1)
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}

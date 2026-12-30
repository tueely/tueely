/**
 * What's live from today to a week from now, for the page that says so. The
 * times are the weekly ones: see times.ts.
 *
 * What changes is said on the channel, as it always was: "No class tonight."
 * The site shows the last of those over the times, and doesn't try to
 * understand it. What it does know is when a session really began. So when
 * there hasn't been one for over a week, it's a break: the times are only
 * "the usual times", and nobody is told that something is on tonight.
 */
import { addDays, clockTime, dateFormat, daysBetween, formatDate, formatTime, localDate, localMinutes, markdownText, parseClockTime, serviceOf, weekdayIndex, zonedTime, type ResolvedSite } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { listPages, listPlaylists, listSources, type ChannelPage, type ChannelSource } from "./posts.js";
import { namesDay, readProgram, type ProgramPlace } from "./program.js";
import { hasWords, nameIn, readPlace } from "./series.js";
import { messageAddress } from "./telegram.js";
import { listTimes, NEAR, type PageTimes, type ProgramTime } from "./times.js";
import { joinView, liveViews, type LiveView } from "./views.js";

/** How long after its start a session is still today's, in minutes. */
const AFTER_START = 120;
/** After this many days without a session it's a break. */
const BREAK = 8;
/** For how many days something that was said can be news, when no session has begun since. */
const LONGEST_BREAK = 200;
/** And on a channel where the site hasn't heard of a session yet. */
const A_WEEK = 7;

export interface SessionView {
  readonly id: string;
  /** "Today", "Tomorrow", "Thursday" */
  readonly day: string;
  /** "December 31". Empty for one of the usual times, which isn't on a date. */
  readonly date: string;
  /** Further off than the days people know by their names. */
  readonly isFar: boolean;
  /** For machines: "2026-12-31 20:30", or "20:30". */
  readonly at: string;
  readonly time: string;
  readonly title: string;
  readonly text: string;
  readonly isToday: boolean;
  /** Going on right now. */
  readonly isOn: boolean;
  /** Whose it is, when there's more than one channel with times. */
  readonly page: { readonly title: string; readonly href: string } | null;
  /** Where what was recorded of it is. */
  readonly lists: readonly { readonly title: string; readonly href: string }[];
}

export interface NewsView {
  readonly id: string;
  /** "Today", "Yesterday", "August 28" */
  readonly day: string;
  /** "Posted at 4:28 p.m." */
  readonly posted: string;
  /** In markdown. */
  readonly text: string;
  readonly href: string | null;
  readonly label: string;
}

export interface BreakView {
  readonly page: { readonly title: string; readonly href: string } | null;
  /** "Nothing has been live since Friday, November 27." */
  readonly since: string;
  readonly sessions: readonly SessionView[];
}

export interface LiveWeek {
  /** What's going on right now. */
  readonly live: readonly LiveView[];
  readonly news: readonly NewsView[];
  /** "It starts again on Monday, January 4.", for each channel that's waiting for that. */
  readonly starts: readonly string[];
  readonly sessions: readonly SessionView[];
  readonly breaks: readonly BreakView[];
  /** "Times are in Eastern Time." */
  readonly zone: string;
  /** Where the channels with something on are, for whoever comes before it begins. */
  readonly join: readonly { readonly href: string; readonly label: string }[];
}

/** What says that something is about the times, in the languages it can be read in. In any other, all of it is taken to be. */
const READS = /^(?:en|fr|ar)\b/i;
const words = (latin: string, arabic: string) => new RegExp(`\\b(?:${latin})\\b|(?<!\\p{L})[وف]?(?:${arabic})(?!\\p{L})`, "iu");
const OF_TIMES = words(
  "class(?:es)?|lessons?|sessions?|lectures?|talks?|courses?|workshops?|(?:live)?streams?|live|dars|duroos|halaqah?|today|tonight|tomorrow|cancel\\w*|postpon\\w*|resched\\w*|moved|resum\\w*|on hold|further notice|schedule|leçons?|cours|séances?|conférences?|en direct|aujourd['’]hui|ce soir|demain|annul\\w*|report\\w*|repren\\w*|nouvel ordre|horaires?",
  "(?:ال|لل|بال|ب)?(?:درس|دروس|حلقة|محاضرة|مجلس|بث|ت[أؤ]جيل|[إا]لغاء|موعد|مواعيد)|اليوم|الليلة|غد[اً]?|[يت]ؤجل|[أا]لغي|[ين]ستأنف|[إا]شعار آخر",
);
/** What says for how long. "No class tonight" is only news on that evening, and "until spring" is until there's one again. */
const FOR_LONGER = words(
  "until|till|resum\\w*|restart\\w*|return\\w*|(?:is|are|am|be|come|get) back|weeks?|months?|on hold|break|holidays?|further notice|jusqu\\w*|repren\\w*|reprise|retour|semaines?|mois|vacances|pause|suspend\\w*",
  "حتى|[إا]لى [أا]ن|[ين]ستأنف|استئناف|نعود|عودة|(?:ال)?(?:[أا]سبوع|شهر|[إا]جازة|عطلة)|توقف",
);
const TODAY = words("today|tonight|this (?:morning|afternoon|evening)|aujourd['’]hui|ce (?:matin|soir)|cet après-midi", "اليوم|الليلة");
const TOMORROW = words("tomorrow|demain", "غد[اً]?");
/** For how many days after the one it was posted on. */
const lastsFor = (text: string, longest: number) => (FOR_LONGER.test(text) ? longest : TODAY.test(text) && !TOMORROW.test(text) ? 0 : 1);

interface NoteRow {
  id: string;
  chat_id: string;
  text: string;
  posted_at: string;
}

/** Whether what's said in a channel can be shown to everybody: anyone can read it there, or it's on the site anyway. What waits to be looked at isn't. */
const isPublic = (source: ChannelSource) => source.service === "telegram" && source.kind !== "person" && source.showsAtOnce && ((source.kind === "channel" && source.username !== null) || source.takes.includes("text"));

/** What was said last about a page's times, for as long as it's news. */
function newsOf(site: ResolvedSite, sources: readonly ChannelSource[], notes: readonly NoteRow[], now: number): NewsView | null {
  const { locale, timezone } = site.site;
  const today = localDate(now, timezone);
  const began = lastBegan(sources);
  for (const note of notes) {
    const source = sources.find((entry) => entry.id === note.chat_id);
    if (!source || !isPublic(source) || (began && note.posted_at <= began)) continue;
    // Of a new program, what's written around it. The times are in the list. A first line that stands apart is only how it begins.
    const text = (readProgram(note.text, site.site)?.rest ?? note.text).replace(/^\*\*(.+)\*\*(?=\n|$)/, "$1");
    const name = nameIn(text, locale);
    // "The third lesson of …" belongs to a recording that's on its way.
    if (!text || (name && !name.text && readPlace(name.title))) continue;
    if (READS.test(locale) && !OF_TIMES.test(text) && !namesDay(text, site.site)) continue;
    const days = daysBetween(localDate(Date.parse(note.posted_at), timezone), today);
    if (days > lastsFor(text, began ? LONGEST_BREAK : A_WEEK)) return null;
    const time = formatTime(clockTime(localMinutes(Date.parse(note.posted_at), timezone)), locale);
    const [, chat, message] = /^telegram:(-?\d+):(\d+)$/.exec(note.id) ?? [];
    const href = chat ? messageAddress({ id: Number(chat), type: source.kind === "group" ? "supergroup" : "channel", ...(source.username ? { username: source.username } : {}) }, Number(message)) : null;
    return {
      id: note.id,
      day: days < 1 ? site.t("channels.live.today") : days === 1 ? site.t("channels.live.yesterday") : shortDate(site, localDate(Date.parse(note.posted_at), timezone)),
      posted: site.t("channels.live.posted", { time }),
      text,
      // Only members can open one in a private channel.
      href: source.username ? href : null,
      label: site.t("channels.elsewhere", { service: serviceOf("https://t.me/") }),
    };
  }
  return null;
}

/** "December 31" */
const shortDate = (site: ResolvedSite, date: string) => dateFormat(site.site.locale, { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** When the last session began that the site heard of. */
const lastBegan = (sources: readonly ChannelSource[]): string | null => sources.flatMap((source) => (source.isThere ? [source.liveLast, source.liveSince] : [])).filter((at) => at !== null).sort().at(-1) ?? null;

/** "Friday, November 27", with the year when that isn't clear. */
function dayName(site: ResolvedSite, date: string, today: string): string {
  const { locale } = site.site;
  return Math.abs(daysBetween(date, today)) < LONGEST_BREAK ? formatDate(date, locale) : dateFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/** The day the last session was on, when it's been long enough since then to call it a break. A new program is a new start, and so is a day to begin again. */
export function breakSince({ program, from }: Pick<PageTimes, "program" | "from">, sources: readonly ChannelSource[], { timezone }: ProgramPlace, now: number): string | null {
  const began = lastBegan(sources);
  if (!began) return null;
  const last = localDate(Date.parse(began), timezone);
  const start = [last, program ? localDate(Date.parse(program.at), timezone) : "", from ?? ""].sort().at(-1)!;
  return daysBetween(start, localDate(now, timezone)) >= BREAK ? last : null;
}

/** A page with times, and what's there to say about them. */
interface Timed extends PageTimes {
  readonly page: ChannelPage;
  readonly sources: readonly ChannelSource[];
  readonly lists: readonly ChannelPage[];
}

interface Planned {
  readonly date: string;
  readonly of: Timed;
  readonly time: ProgramTime;
}

const byDate = (a: Planned, b: Planned) => a.date.localeCompare(b.date) || a.time.startsAt.localeCompare(b.time.startsAt);

/** For a page where only something planned is known. */
const NO_TIMES: PageTimes = { times: [], program: null, follows: true, from: null, showsNews: true };

/** Every session from today to a week from now, or from the day it starts again. One that's `over` is next week's. */
function planned(all: readonly Timed[], today: string, isOver: (of: Timed, time: ProgramTime) => boolean): Planned[] {
  return all
    .flatMap((of) => {
      const first = of.from && of.from > today ? of.from : today;
      return of.times.map((time) => {
        const days = (time.weekday - weekdayIndex(first) + 7) % 7;
        return { date: addDays(first, first === today && days === 0 && isOver(of, time) ? 7 : days), of, time };
      });
    })
    .sort(byDate);
}

export interface WeekQuery {
  /** Of this page only, whoever finds it. */
  readonly page?: ChannelPage | null;
  readonly now?: number;
}

/** What a channel's own page says about its times, in a line. */
export interface NextView {
  /** "Monday 8:30 p.m.", or the day something was said on. */
  readonly sign: string;
  /** What's on, or what was said. */
  readonly text: string;
  readonly link: { readonly href: string; readonly label: string; readonly isOutside: boolean } | null;
}

/** What was said last about one page's times, or else what's next. Nothing during a break: there isn't anything to come. */
export function nextOf(site: ResolvedSite, page: ChannelPage, week: LiveWeek): NextView | null {
  const [[news], [next], [join]] = [week.news, week.sessions, week.join];
  if (!news && !next) return null;
  // The rest is on the page with everything that's live, which has what everybody may find.
  const hasRest = page.shown === "all" && (week.sessions.length > 1 || news !== undefined) && site.hasRoute("channels.live");
  return {
    sign: news ? news.day : `${next!.isFar ? next!.date : next!.day} ${next!.time}`,
    text: news ? markdownText(news.text) : next!.title,
    link: hasRest ? { href: site.href("channels.live"), label: site.t("channels.live.all"), isOutside: false } : join ? { ...join, isOutside: true } : null,
  };
}

/** Everything the page with what's live says. */
export async function readWeek(db: Database, site: ResolvedSite, { page: only = null, now = Date.now() }: WeekQuery = {}): Promise<LiveWeek> {
  const { locale, timezone } = site.site;
  const [pages, everything, sources] = await Promise.all([only ? [only] : listPages(db, { look: "posts" }), listTimes(db), listSources(db)]);
  const today = localDate(now, timezone);
  const hasTimes = pages.some((page) => everything.has(page.id));
  const [lists, notes] = await Promise.all([hasTimes ? listPlaylists(db) : [], hasTimes ? lastNotes(db, addDays(today, -LONGEST_BREAK)) : []]);
  const timed = pages.flatMap((page): Timed[] => {
    const times = everything.get(page.id);
    return times ? [{ ...times, page, sources: sources.filter((source) => source.pageId === page.id), lists: lists.filter((list) => list.parent?.id === page.id) }] : [];
  });

  const isNamed = timed.length > 1;
  const pageOf = ({ page }: Timed) => (isNamed ? { title: page.title, href: site.href("channels.page", { page: page.slug }) } : null);
  const live = liveViews(site, pages, sources, { now, times: everything });
  const since = (of: Timed) => breakSince(of, of.sources, site.site, now);
  const minutesOf = (time: ProgramTime) => parseClockTime(time.startsAt) ?? 0;
  /** Whether something at this moment is the session of that day. */
  const isThat = (at: string | number | null, date: string, time: ProgramTime) => {
    const moment = at === null ? NaN : new Date(at).getTime();
    return !Number.isNaN(moment) && localDate(moment, timezone) === date && Math.abs(localMinutes(moment, timezone) - minutesOf(time)) <= NEAR;
  };
  const isOn = (of: Timed, time: ProgramTime, date: string) => live.some((entry) => entry.isOn && entry.page.id === of.page.id) && of.sources.some((source) => isThat(source.liveSince, date, time));
  /** It began and isn't going on any more, or it was a while ago. */
  const isOver = (of: Timed, time: ProgramTime) => !isOn(of, time, today) && (of.sources.some((source) => isThat(source.liveLast, today, time)) || minutesOf(time) + AFTER_START < localMinutes(now, timezone));
  const view = (of: Timed, time: ProgramTime, date: string | null): SessionView => {
    const days = date ? daysBetween(today, date) : 0;
    const weekday = dateFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + time.weekday)));
    return {
      id: `${of.page.id} ${date ?? ""} ${time.weekday} ${time.startsAt} ${time.title}`,
      day: date === null || days > 1 ? weekday : site.t(days === 0 ? "channels.live.today" : "channels.live.tomorrow"),
      date: date ? shortDate(site, date) : "",
      isFar: days > 6,
      at: date ? `${date} ${time.startsAt}` : time.startsAt,
      time: formatTime(time.startsAt, locale),
      title: time.title,
      text: time.text,
      isToday: date === today,
      isOn: date !== null && isOn(of, time, date),
      page: pageOf(of),
      lists: of.lists.filter((list) => [list.title, list.series, ...list.names].some((name) => name && hasWords(`${time.title} ${time.text}`, name))).map((list) => ({ title: list.title, href: site.href("channels.page", { page: list.slug }) })),
    };
  };

  const going = timed.filter((of) => since(of) === null);
  const weekly = planned(going, today, isOver);
  // One that's planned on Telegram: at the time of one in the list it's that one, and any other goes with them.
  const announced = live.flatMap((entry): Planned[] => {
    const page = entry.isOn || entry.at === null ? null : pages.find((other) => other.id === entry.page.id);
    if (!page) return [];
    const date = localDate(entry.at!, timezone);
    const usual = weekly.find(({ of, time, date: day }) => of.page.id === page.id && isThat(entry.at, day, time));
    const of = usual?.of ?? timed.find((other) => other.page.id === page.id) ?? { ...NO_TIMES, page, sources: sources.filter((source) => source.pageId === page.id), lists: [] };
    return [{ date, of, time: { weekday: weekdayIndex(date), title: page.title, text: "", ...usual?.time, startsAt: clockTime(localMinutes(entry.at!, timezone)) } }];
  });
  const sessions = [...weekly.filter(({ of, time, date }) => !announced.some((other) => other.of.page.id === of.page.id && isThat(zonedTime(other.date, minutesOf(other.time), timezone), date, time))), ...announced].sort(byDate);
  return {
    live: live.filter((entry) => entry.isOn),
    news: timed.flatMap((of) => (of.showsNews ? (newsOf(site, of.sources, notes, now) ?? []) : [])),
    starts: going.flatMap(({ from, page }) => (from && from > today ? [site.t(isNamed ? "channels.live.startsNamed" : "channels.live.starts", { date: dayName(site, from, today), page: page.title })] : [])),
    sessions: sessions.map(({ of, time, date }) => view(of, time, date)),
    breaks: timed.flatMap((of) => {
      const last = since(of);
      return last ? [{ page: pageOf(of), since: site.t("channels.live.since", { date: dayName(site, last, today) }), sessions: of.times.map((time) => view(of, time, null)) }] : [];
    }),
    zone: site.t("channels.live.zone", { zone: dateFormat(locale, { timeZone: timezone, timeZoneName: "longGeneric" }).formatToParts(new Date(now)).find((part) => part.type === "timeZoneName")?.value ?? timezone }),
    join: [...new Map((timed.length > 0 ? timed.map(({ page }) => page) : pages).flatMap((page) => joinView(site, page, sources.filter((source) => source.pageId === page.id))?.href ?? []).map((href) => [href, { href, label: site.t("channels.liveJoin", { service: serviceOf(href) }) }])).values()],
  };
}

const lastNotes = async (db: Database, since: string): Promise<NoteRow[]> =>
  (await db.prepare("SELECT id, chat_id, text, posted_at FROM channels_notes WHERE used = 0 AND is_hidden = 0 AND posted_at >= ? ORDER BY posted_at DESC, created_at DESC LIMIT 100").bind(since).all<NoteRow>()).results;

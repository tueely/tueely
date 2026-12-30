/**
 * When a channel is live, week after week. The times come from the program
 * somebody posts there, and a newer one takes its place: see program.ts.
 * Somebody can write them here instead, and then what's posted leaves them
 * alone, until they say to follow it again.
 *
 * What the site makes of them is in week.ts.
 */
import { isLocalDate, localDate, localMinutes, parseClockTime, weekdayIndex } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { readProgram, type ProgramPlace, type ProgramTime } from "./program.js";

export type { ProgramTime } from "./program.js";

/** A page's weekly times, and how they got there. */
export interface PageTimes {
  readonly times: readonly ProgramTime[];
  /** The last program that was posted: its message, and when. */
  readonly program: { readonly key: string; readonly at: string } | null;
  /** Whether a new program there changes them. */
  readonly follows: boolean;
  /** After a break: nothing is on before this day. */
  readonly from: string | null;
  /** Whether what was said last about them is shown with them. */
  readonly showsNews: boolean;
}

interface ProgramRow {
  program: string | null;
  program_at: string | null;
  program_text: string;
  reads_program: number;
  look: string;
}

interface TimesRow extends Omit<ProgramRow, "program_text" | "look"> {
  id: string;
  times_from: string | null;
  shows_news: number;
  weekday: number | null;
  starts_at: string | null;
  title: string | null;
  text: string | null;
}

/** By page: those that have times, or all that are asked for. */
export async function listTimes(db: Database, ids: readonly string[] | null = null): Promise<Map<string, PageTimes>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.program, p.program_at, p.reads_program, p.times_from, p.shows_news, t.weekday, t.starts_at, t.title, t.text
       FROM channels_pages p ${ids ? "LEFT " : ""}JOIN channels_times t ON t.page_id = p.id ${ids ? `WHERE p.id IN (${ids.map(() => "?").join(", ")})` : ""} ORDER BY t.weekday, t.starts_at, t.rowid`,
    )
    .bind(...(ids ?? []))
    .all<TimesRow>();
  const pages = new Map<string, PageTimes & { readonly times: ProgramTime[] }>();
  for (const row of results) {
    const page = pages.get(row.id) ?? {
      times: [],
      program: row.program && row.program_at ? { key: row.program, at: row.program_at } : null,
      follows: row.reads_program === 1,
      from: row.times_from,
      showsNews: row.shows_news === 1,
    };
    pages.set(row.id, page);
    if (row.weekday !== null) page.times.push({ weekday: Number(row.weekday), startsAt: row.starts_at!, title: row.title!, text: row.text! });
  }
  return pages;
}

/** How far from its time a session may begin and still be that one, in minutes. */
export const NEAR = 90;

/** The weekly time that something at this moment is for. */
export function timeAt(times: readonly ProgramTime[], at: string | number, timezone: string): ProgramTime | null {
  const moment = new Date(at).getTime();
  if (Number.isNaN(moment)) return null;
  const [weekday, minutes] = [weekdayIndex(localDate(moment, timezone)), localMinutes(moment, timezone)];
  return times.find((time) => time.weekday === weekday && Math.abs(minutes - (parseClockTime(time.startsAt) ?? 0)) <= NEAR) ?? null;
}

/** The same for the same times, in whatever order. */
const listed = (times: readonly ProgramTime[]) => times.map((time) => `${time.weekday} ${time.startsAt} ${time.title} ${time.text}`).sort().join("\n");

const replaceTimes = (db: Database, pageId: string, times: readonly ProgramTime[]) => [
  db.prepare("DELETE FROM channels_times WHERE page_id = ?").bind(pageId),
  ...times.map((time) => db.prepare("INSERT OR IGNORE INTO channels_times (page_id, weekday, starts_at, title, text) VALUES (?, ?, ?, ?, ?)").bind(pageId, time.weekday, time.startsAt, time.title, time.text)),
];

/** Something posted on a page's channel. */
export interface Posted {
  /** The message: "telegram:-1001234567890:42". */
  readonly key: string;
  readonly at: string;
  /** In markdown. */
  readonly text: string;
}

/**
 * Takes a page's times from what was posted, when that's a program and there
 * isn't a newer one. One that's `pinned` is the one that counts, however old
 * it is. With `isHeld` it's only remembered, for someone to look at first.
 */
export async function followProgram(db: Database, place: ProgramPlace, pageId: string, { key, at, text }: Posted, { pinned = false, isHeld = false }: { readonly pinned?: boolean; readonly isHeld?: boolean } = {}): Promise<boolean> {
  const page = await db.prepare("SELECT program, program_at, program_text, reads_program, look FROM channels_pages WHERE id = ?").bind(pageId).first<ProgramRow>();
  // Where quotes are passed on, somebody passing on a program too isn't the one who says when it's live.
  if (!page || page.look === "quotes") return false;
  const isKnown = page.program === key;
  const program = readProgram(text, place, { pinned: pinned || isKnown });
  const setTimes = page.reads_program === 1 && !isHeld;
  if (!program) {
    // It was changed there, and isn't one any more.
    if (isKnown) await db.batch([db.prepare("UPDATE channels_pages SET program = NULL, program_at = NULL, program_text = '' WHERE id = ?").bind(pageId), ...(setTimes ? replaceTimes(db, pageId, []) : [])]);
    return false;
  }
  if (!isKnown && !pinned && page.program_at && at < page.program_at) return false;
  // A word put right in it isn't a new program. Another time is.
  const isSame = isKnown && listed(readProgram(page.program_text, place, { pinned: true })?.times ?? []) === listed(program.times);
  await db.batch([db.prepare("UPDATE channels_pages SET program = ?, program_at = ?, program_text = ? WHERE id = ?").bind(key, isSame ? page.program_at : at, text, pageId), ...(setTimes ? replaceTimes(db, pageId, program.times) : [])]);
  return true;
}

/** Goes by the last program that was posted again, whatever was written here. */
export async function followAgain(db: Database, place: ProgramPlace, pageId: string): Promise<void> {
  const page = await db.prepare("SELECT program_text FROM channels_pages WHERE id = ?").bind(pageId).first<{ program_text: string }>();
  const program = page?.program_text ? readProgram(page.program_text, place, { pinned: true }) : null;
  await db.batch([db.prepare("UPDATE channels_pages SET reads_program = 1 WHERE id = ?").bind(pageId), ...(program ? replaceTimes(db, pageId, program.times) : [])]);
}

export interface TimesInput {
  readonly times: readonly ProgramTime[];
  readonly from: string | null;
  readonly showsNews: boolean;
}

/** How many times a week has room for. */
const MOST_TIMES = 60;

/** Times written on the page's own editor. Null when one of them isn't right: it has no name, or no time. */
export function readTimes(value: unknown): ProgramTime[] | null {
  if (!Array.isArray(value) || value.length > MOST_TIMES) return null;
  const times: ProgramTime[] = [];
  for (const entry of value as readonly Readonly<Record<string, unknown>>[]) {
    const [title, text, startsAt] = [entry?.title, entry?.text, entry?.startsAt].map((said) => (typeof said === "string" ? said.trim() : ""));
    const weekday = Number(entry?.weekday);
    if (!title || !Number.isInteger(weekday) || weekday < 0 || weekday > 6 || parseClockTime(startsAt!) === null) return null;
    times.push({ weekday, startsAt: startsAt!.padStart(5, "0"), title: title.slice(0, 160), text: text!.slice(0, 300) });
  }
  return times;
}

/** Keeps what somebody wrote. Without a time left, the next program that's posted is followed again. */
export async function saveTimes(db: Database, pageId: string, { times, from, showsNews }: TimesInput): Promise<void> {
  const before = (await listTimes(db, [pageId])).get(pageId);
  if (!before) return;
  const isChanged = listed(times) !== listed(before.times);
  await db.batch([
    db
      .prepare("UPDATE channels_pages SET times_from = ?, shows_news = ?, reads_program = ? WHERE id = ?")
      .bind(from && isLocalDate(from) ? from : null, showsNews ? 1 : 0, times.length === 0 || (before.follows && !isChanged) ? 1 : 0, pageId),
    ...(isChanged ? replaceTimes(db, pageId, times) : []),
  ]);
}

/** Takes something that was said off the page with what's live. */
export async function hideNews(db: Database, id: string): Promise<void> {
  await db.prepare("UPDATE channels_notes SET is_hidden = 1 WHERE id = ?").bind(id).run();
}

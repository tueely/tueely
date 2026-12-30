/**
 * Playlists: the recordings of a page put together, such as every lesson of
 * one class among everything a teacher posts. A recording stays on the page
 * it was posted to, with its one address, and can be in several.
 *
 * They fill themselves. A playlist has names, and a recording with one of
 * them in its own comes in: "The third lesson of Bread at home" goes to
 * "Bread at home". A page also makes a playlist when it sees a series in
 * what its recordings are called: see series.ts. Whoever looks after the
 * site can still put a recording in by hand, or take one out for good.
 */
import type { Database } from "../../server/index.js";
import type { PostKind } from "./kinds.js";
import { addPage, linesOf, type ChannelPage } from "./posts.js";
import { findSeries, foldName, hasWords, seriesKey, seriesOf, splitName } from "./series.js";

/** What goes in a playlist: what's listened to or watched one after another. */
const LISTABLE = "kind IN ('sound', 'video')";

interface Named {
  readonly id: string;
  readonly title: string;
}

/** D1 takes a hundred values at a time. */
const AT_ONCE = 90;
function* inParts<T>(all: readonly T[], size = AT_ONCE): Generator<readonly T[]> {
  for (let at = 0; at < all.length; at += size) yield all.slice(at, at + size);
}

const isNamedIn = (names: readonly string[], title: string) => names.some((name) => hasWords(title, name));

/**
 * Puts a page's recordings in the playlists their names belong to, and makes
 * a playlist for a series that has none yet. `only` are those that are new
 * or were given another name; without it, every one is looked at.
 */
export async function arrange(db: Database, pageId: string, only?: readonly string[]): Promise<void> {
  const page = await db.prepare("SELECT makes_lists, no_lists FROM channels_pages WHERE id = ? AND parent_id IS NULL").bind(pageId).first<{ makes_lists: number; no_lists: string }>();
  if (!page) return;
  const lists = await namesOfLists(db, pageId);
  if (lists.length > 0) {
    const changed = await matchNames(db, await recordingsOf(db, pageId, only), lists);
    await noteSeries(db, changed);
  }
  if (page.makes_lists !== 1) return;
  const { results: loose } = await db
    .prepare(`SELECT id, title FROM channels_posts WHERE page_id = ? AND ${LISTABLE} AND id NOT IN (SELECT post_id FROM channels_listed WHERE how != 'out') ORDER BY posted_at, position`)
    .bind(pageId)
    .all<Named>();
  const unwanted = new Set(linesOf(page.no_lists));
  for (const { key, name } of findSeries(loose)) {
    if (unwanted.has(key)) continue;
    const { title, about } = splitName(name);
    // The oldest first: the first lesson is where people start.
    await addPlaylist(db, pageId, title, { text: about });
  }
}

/** A page's playlists, with the names that bring a recording to each. */
async function namesOfLists(db: Database, pageId: string): Promise<{ readonly id: string; readonly names: readonly string[] }[]> {
  const { results } = await db.prepare("SELECT id, names FROM channels_pages WHERE parent_id = ?").bind(pageId).all<{ id: string; names: string }>();
  return results.map((row) => ({ id: row.id, names: linesOf(row.names) }));
}

async function recordingsOf(db: Database, pageId: string, only?: readonly string[]): Promise<Named[]> {
  if (!only) return (await db.prepare(`SELECT id, title FROM channels_posts WHERE page_id = ? AND ${LISTABLE} ORDER BY posted_at, position`).bind(pageId).all<Named>()).results;
  const found: Named[] = [];
  for (const ids of inParts(only)) found.push(...(await db.prepare(`SELECT id, title FROM channels_posts WHERE ${LISTABLE} AND id IN (${ids.map(() => "?").join(", ")}) ORDER BY posted_at, position`).bind(...ids).all<Named>()).results);
  return found;
}

/** Puts recordings in the playlists with a name that's in theirs, and takes them out of those that only had them for one. What's by hand stays as it is. Gives the playlists that changed. */
async function matchNames(db: Database, recordings: readonly Named[], lists: readonly { readonly id: string; readonly names: readonly string[] }[]): Promise<string[]> {
  const now = new Map<string, string>();
  for (const ids of inParts(lists.map((list) => list.id))) {
    const { results } = await db.prepare(`SELECT list_id, post_id, how FROM channels_listed WHERE list_id IN (${ids.map(() => "?").join(", ")})`).bind(...ids).all<{ list_id: string; post_id: string; how: string }>();
    for (const row of results) now.set(`${row.list_id} ${row.post_id}`, row.how);
  }
  const changed = new Set<string>();
  const changes = lists.flatMap((list) =>
    recordings.flatMap(({ id, title }) => {
      const how = now.get(`${list.id} ${id}`);
      const isIn = isNamedIn(list.names, title);
      if (isIn && how === undefined) {
        changed.add(list.id);
        return [db.prepare("INSERT INTO channels_listed (list_id, post_id, how, position) VALUES (?1, ?2, 'name', (SELECT COALESCE(MAX(position), 0) + 1 FROM channels_listed WHERE list_id = ?1)) ON CONFLICT DO NOTHING").bind(list.id, id)];
      }
      if (how !== undefined) changed.add(list.id);
      return !isIn && how === "name" ? [db.prepare("DELETE FROM channels_listed WHERE list_id = ? AND post_id = ?").bind(list.id, id)] : [];
    }),
  );
  for (const some of inParts(changes)) await db.batch([...some]);
  return [...changed];
}

/** Notes what each playlist's recordings are lessons of, which is what lets the site call one "Lesson 3" there. */
async function noteSeries(db: Database, lists: readonly string[]): Promise<void> {
  for (const id of lists) {
    const { results } = await db.prepare("SELECT p.title FROM channels_listed l JOIN channels_posts p ON p.id = l.post_id WHERE l.list_id = ? AND l.how != 'out'").bind(id).all<{ title: string }>();
    const series = seriesOf(results.map((row) => row.title));
    await db.prepare("UPDATE channels_pages SET series = ?1 WHERE id = ?2 AND series != ?1").bind(series, id).run();
  }
}

/** Adds a playlist to a page, with every recording that has its name. Null without a name. */
export async function addPlaylist(db: Database, pageId: string, title: string, { text = "", names = [title] }: { readonly text?: string; readonly names?: readonly string[] } = {}): Promise<string | null> {
  const id = await addPage(db, title, { parentId: pageId, sort: "oldest", text, names: cleanNames(names) });
  if (id) await fillPlaylist(db, { id, parent: { id: pageId } });
  return id;
}

/** Looks through its page again for what belongs in a playlist: after its names were changed. */
export async function fillPlaylist(db: Database, list: { readonly id: string; readonly parent: Pick<ChannelPage, "id"> | null }): Promise<void> {
  if (!list.parent) return;
  const lists = (await namesOfLists(db, list.parent.id)).filter((entry) => entry.id === list.id);
  await matchNames(db, await recordingsOf(db, list.parent.id), lists);
  await noteSeries(db, [list.id]);
}

/** Names as they're kept: without empty ones, or one that's there already. */
export function cleanNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.flatMap((name) => {
    const [clean, folded] = [name.replace(/\s+/g, " ").trim().slice(0, 200), foldName(name)];
    if (!folded || seen.has(folded)) return [];
    seen.add(folded);
    return [clean];
  });
}

/** Puts recordings of its page in a playlist by hand, after what's there. */
export async function putIn(db: Database, listId: string, posts: readonly string[]): Promise<void> {
  const put = posts.map((post) =>
    db
      .prepare(
        `INSERT INTO channels_listed (list_id, post_id, how, position)
         SELECT ?1, p.id, 'hand', (SELECT COALESCE(MAX(position), 0) + 1 FROM channels_listed WHERE list_id = ?1) FROM channels_posts p JOIN channels_pages l ON l.id = ?1 AND l.parent_id = p.page_id WHERE p.id = ?2 AND p.${LISTABLE}
         ON CONFLICT (list_id, post_id) DO UPDATE SET how = 'hand', position = excluded.position WHERE how = 'out'`,
      )
      .bind(listId, post),
  );
  for (const some of inParts(put)) await db.batch([...some]);
  await noteSeries(db, [listId]);
}

/** Takes a recording out of a playlist. It stays out, whatever it's called. */
export async function takeOut(db: Database, listId: string, post: string): Promise<void> {
  await db.prepare("UPDATE channels_listed SET how = 'out' WHERE list_id = ? AND post_id = ?").bind(listId, post).run();
  await noteSeries(db, [listId]);
}

/** Puts a recording in exactly these of its page's playlists. */
export async function setPlaylists(db: Database, post: string, lists: readonly string[]): Promise<void> {
  const { results } = await db.prepare("SELECT list_id FROM channels_listed WHERE post_id = ? AND how != 'out'").bind(post).all<{ list_id: string }>();
  const now = results.map((row) => row.list_id);
  for (const list of now) if (!lists.includes(list)) await takeOut(db, list, post);
  for (const list of lists) if (!now.includes(list)) await putIn(db, list, [post]);
}

export interface NotListed {
  readonly id: string;
  readonly kind: PostKind;
  readonly title: string;
  readonly text: string;
  readonly postedAt: string;
}

/** What else of its page could be in a playlist, the newest first. */
export async function notIn(db: Database, list: Pick<ChannelPage, "id" | "parent">): Promise<NotListed[]> {
  const { results } = await db
    .prepare(`SELECT id, kind, title, substr(text, 1, 200) AS text, posted_at AS postedAt FROM channels_posts WHERE page_id = ? AND ${LISTABLE} AND id NOT IN (SELECT post_id FROM channels_listed WHERE list_id = ? AND how != 'out') ORDER BY posted_at DESC, position DESC LIMIT 2000`)
    .bind(list.parent?.id ?? "", list.id)
    .all<NotListed>();
  return results;
}

/** Whether a page makes playlists by itself. It starts with what's on it already. */
export async function setMakesLists(db: Database, pageId: string, makes: boolean): Promise<void> {
  await db.prepare("UPDATE channels_pages SET makes_lists = ? WHERE id = ? AND parent_id IS NULL").bind(makes ? 1 : 0, pageId).run();
  if (makes) await arrange(db, pageId);
}

export type ListOfPost = Pick<ChannelPage, "id" | "slug" | "title" | "series">;

/** The playlists each of some recordings is in, in the owner's order. Without `all`, only those that are for everyone. */
export async function playlistsOf(db: Database, posts: readonly string[], { all = false }: { readonly all?: boolean } = {}): Promise<ReadonlyMap<string, readonly ListOfPost[]>> {
  const found = new Map<string, ListOfPost[]>();
  const parts = await Promise.all(
    Array.from(inParts(posts), (ids) =>
      db
        .prepare(
          `SELECT l.post_id, p.id, p.slug, p.title, p.series FROM channels_listed l JOIN channels_pages p ON p.id = l.list_id
           WHERE l.how != 'out'${all ? "" : " AND p.shown = 'all'"} AND l.post_id IN (${ids.map(() => "?").join(", ")}) ORDER BY p.position, p.created_at`,
        )
        .bind(...ids)
        .all<ListOfPost & { post_id: string }>(),
    ),
  );
  for (const { results } of parts) for (const { post_id: post, ...list } of results) found.set(post, [...(found.get(post) ?? []), list]);
  return found;
}

/** Deletes a playlist. What was in it stays on its page, which doesn't make the same one again. */
export async function deletePlaylist(db: Database, list: Pick<ChannelPage, "id" | "series" | "names" | "parent">): Promise<void> {
  if (!list.parent) return;
  const keys = new Set([list.series, ...list.names.map(seriesKey)].filter(Boolean));
  await db.batch([
    db.prepare("DELETE FROM channels_listed WHERE list_id = ?").bind(list.id),
    db.prepare("DELETE FROM channels_pages WHERE id = ? AND parent_id IS NOT NULL").bind(list.id),
    ...[...keys].map((key) => db.prepare("UPDATE channels_pages SET no_lists = CASE no_lists WHEN '' THEN ?1 ELSE no_lists || char(10) || ?1 END WHERE id = ?2").bind(key, list.parent!.id)),
  ]);
}

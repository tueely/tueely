// The newsletter's list, from the database. Public, for a client's own
// pages: import from "tueely/newsletter/server".
import { newId, randomToken, type Database } from "../../server/index.js";

export interface Subscriber {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly status: "on" | "off";
  readonly source: "site" | "staff";
  readonly token: string;
  readonly joinedAt: string;
  readonly leftAt: string | null;
}

const COLUMNS = "id, email, name, status, source, token, joined_at AS joinedAt, left_at AS leftAt";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type JoinResult = { readonly ok: true; readonly email: string } | { readonly ok: false; readonly problem: "email" | "left" };

/**
 * Puts someone on the list. Signing up twice changes nothing, and says the
 * same, so the form doesn't tell a stranger who's on it. Someone who left
 * can come back themselves, but staff can't put them back.
 */
export async function joinList(db: Database, input: { readonly email: string; readonly name?: string; readonly consent?: string }, source: "site" | "staff" = "site"): Promise<JoinResult> {
  const email = input.email.trim().toLowerCase().slice(0, 160);
  if (!EMAIL.test(email)) return { ok: false, problem: "email" };
  const row = await db
    .prepare(
      `INSERT INTO newsletter_subscribers (id, email, name, source, consent, token) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (email) DO UPDATE SET status = 'on', left_at = NULL,
         joined_at = CASE WHEN status = 'off' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE joined_at END,
         consent = excluded.consent, source = excluded.source, name = CASE WHEN excluded.name != '' THEN excluded.name ELSE name END
       WHERE excluded.source = 'site' OR status = 'on'
       RETURNING id`,
    )
    .bind(newId(), email, (input.name ?? "").trim().slice(0, 80), source, (input.consent ?? "").slice(0, 300), randomToken())
    .first();
  return row ? { ok: true, email } : { ok: false, problem: "left" };
}

export async function getSubscriber(db: Database, token: string): Promise<Subscriber | null> {
  return token ? db.prepare(`SELECT ${COLUMNS} FROM newsletter_subscribers WHERE token = ?`).bind(token).first<Subscriber>() : null;
}

/** Takes someone off the list, or puts them back, by the secret in their link. */
export async function setListed(db: Database, token: string, listed: boolean): Promise<void> {
  await db
    .prepare("UPDATE newsletter_subscribers SET status = ?, left_at = ? WHERE token = ?")
    .bind(listed ? "on" : "off", listed ? null : new Date().toISOString(), token)
    .run();
}

export async function listSubscribers(db: Database, status: "on" | "off", { search = "", limit = 500, offset = 0 }: { readonly search?: string; readonly limit?: number; readonly offset?: number } = {}): Promise<Subscriber[]> {
  const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const { results } = await db
    .prepare(`SELECT ${COLUMNS} FROM newsletter_subscribers WHERE status = ? AND (email LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\') ORDER BY ${status === "on" ? "joined_at" : "left_at"} DESC, id LIMIT ? OFFSET ?`)
    .bind(status, like, like, limit, offset)
    .all<Subscriber>();
  return results.map((row) => ({ ...row }));
}

/** How many are on the list, how many left, and how many joined since a moment. */
export async function countSubscribers(db: Database, since: string): Promise<{ readonly on: number; readonly off: number; readonly recent: number }> {
  const row = await db
    .prepare("SELECT SUM(status = 'on') AS onList, SUM(status = 'off') AS offList, SUM(status = 'on' AND joined_at >= ?) AS recent FROM newsletter_subscribers")
    .bind(since)
    .first<{ onList: number | null; offList: number | null; recent: number | null }>();
  return { on: row?.onList ?? 0, off: row?.offList ?? 0, recent: row?.recent ?? 0 };
}

/** Erases someone for good, when they ask for everything about them to go. */
export async function eraseSubscriber(db: Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM newsletter_subscribers WHERE id = ?").bind(id).run();
}

export { newsletterForm } from "./form-data.js";

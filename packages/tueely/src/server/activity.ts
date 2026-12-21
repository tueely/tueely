// The activity log: who changed what in the admin, and when.
import type { Database } from "./database.js";

export interface ActivityEntry {
  readonly id: number;
  readonly actor: string;
  readonly module: string;
  readonly summary: string;
  readonly createdAt: string;
}

/** Notes a change. The summary is in the site's words: "Refunded $12.00 on order A-4821". */
export async function logActivity(db: Database, entry: { actor: string; module: string; summary: string }): Promise<void> {
  await activityStatement(db, entry).run();
}

/** The same, as a statement to run in a batch with the change itself. */
export function activityStatement(db: Database, { actor, module, summary }: { actor: string; module: string; summary: string }) {
  return db.prepare("INSERT INTO core_activity (actor, module, summary, created_at) VALUES (?, ?, ?, ?)").bind(actor, module, summary, new Date().toISOString());
}

/** The latest entries, newest first. `before` is an entry's id, to page back. */
export async function listActivity(db: Database, { before, limit = 50 }: { before?: number; limit?: number } = {}): Promise<ActivityEntry[]> {
  const { results } = await db
    .prepare(
      `SELECT id, actor, module, summary, created_at AS createdAt FROM core_activity ${before ? "WHERE id < ?" : ""} ORDER BY id DESC LIMIT ?`,
    )
    .bind(...(before ? [before, limit] : [limit]))
    .all<ActivityEntry>();
  return results;
}

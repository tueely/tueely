// Limits on how often something can happen: wrong sign-ins, form posts.
// Attempts are rows in core_rate_events, so the limit holds across every
// copy of the Worker.
import type { Database } from "./database.js";

export interface RateLimit {
  /** What's being limited: "signin", "bookings.request". */
  readonly bucket: string;
  /** Whose attempts count together: an IP address, or "all". */
  readonly key: string;
  /** How many attempts are allowed in the window. */
  readonly limit: number;
  readonly windowMinutes: number;
}

/** How many attempts there have been in the window. */
export async function recentAttempts(db: Database, { bucket, key, windowMinutes }: Omit<RateLimit, "limit">, now = Date.now()): Promise<number> {
  const since = new Date(now - windowMinutes * 60_000).toISOString();
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM core_rate_events WHERE bucket = ? AND key = ? AND created_at > ?")
    .bind(bucket, key, since)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** Whether the limit has been reached already. */
export async function isLimited(db: Database, limit: RateLimit, now = Date.now()): Promise<boolean> {
  return (await recentAttempts(db, limit, now)) >= limit.limit;
}

/**
 * Counts one attempt. Rows older than two days in the same bucket are
 * deleted at the same time, so the table stays small.
 */
export async function recordAttempt(db: Database, { bucket, key }: Pick<RateLimit, "bucket" | "key">, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO core_rate_events (bucket, key, created_at) VALUES (?, ?, ?)").bind(bucket, key, new Date(now).toISOString()),
    db.prepare("DELETE FROM core_rate_events WHERE bucket = ? AND created_at < ?").bind(bucket, new Date(now - 2 * 86_400_000).toISOString()),
  ]);
}

/**
 * Counts an attempt and says whether it's over the limit. For public
 * forms: `if (await overLimit(db, {...})) return tooMany`.
 */
export async function overLimit(db: Database, limit: RateLimit, now = Date.now()): Promise<boolean> {
  if (await isLimited(db, limit, now)) return true;
  await recordAttempt(db, limit, now);
  return false;
}

/** The visitor's IP address, as Cloudflare saw it. "unknown" outside Cloudflare. */
export function clientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

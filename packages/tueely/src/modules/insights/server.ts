/**
 * Counting visits. Public, for a client's own pages: import from
 * "tueely/insights/server".
 *
 * To count a person once a day without a cookie, their IP address and
 * browser are hashed with a random key made that day. The next day both the
 * hashes and the key are deleted, so nobody can work back from a count to a
 * person, or follow one from day to day.
 */
import { addDays, isRobot, localDate, type PageVisit } from "../../core/index.js";
import { clientIp, randomToken, readCookie, sha256, type Database } from "../../server/index.js";

/** How long the counts are kept. */
const KEEP_DAYS = 800;

export async function recordVisit({ db, site, path, request }: PageVisit, now = Date.now()): Promise<void> {
  const agent = request.headers.get("User-Agent") ?? "";
  if (!agent || isRobot(agent)) return;
  // The admin shows pages in a frame, and staff look at their own site all day.
  if (/^i?frame$/.test(request.headers.get("Sec-Fetch-Dest") ?? "")) return;
  if (readCookie(request, "__Host-tueely_session") ?? readCookie(request, "tueely_session")) return;

  const day = localDate(now, site.site.timezone);
  const visitor = await sha256(`${await keyFor(db, day)}|${clientIp(request)}|${agent}`);
  const isNew = (await db.prepare("INSERT INTO insights_today (day, visitor) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING day").bind(day, visitor.slice(0, 32)).first()) !== null;
  const count = (kind: "all" | "source" | "device", value: string) =>
    db.prepare("INSERT INTO insights_visits (day, kind, value, visits) VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, value) DO UPDATE SET visits = visits + 1").bind(day, kind, value);
  await db.batch([
    db.prepare("INSERT INTO insights_pages (day, path, views) VALUES (?, ?, 1) ON CONFLICT (day, path) DO UPDATE SET views = views + 1").bind(day, path.slice(0, 300)),
    ...(isNew ? [count("all", ""), count("source", sourceOf(request)), count("device", /Mobi|Android/i.test(agent) ? "phone" : "computer")] : []),
  ]);
}

/** The day's key. The first visit of a day makes one, and clears the days before it. */
async function keyFor(db: Database, day: string): Promise<string> {
  const read = () => db.prepare("SELECT key FROM insights_keys WHERE day = ?").bind(day).first<{ key: string }>();
  const found = await read();
  if (found) return found.key;
  await db.batch([
    db.prepare("INSERT INTO insights_keys (day, key) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(day, randomToken()),
    db.prepare("DELETE FROM insights_keys WHERE day < ?").bind(day),
    db.prepare("DELETE FROM insights_today WHERE day < ?").bind(day),
    db.prepare("DELETE FROM insights_pages WHERE day < ?").bind(addDays(day, -KEEP_DAYS)),
    db.prepare("DELETE FROM insights_visits WHERE day < ?").bind(addDays(day, -KEEP_DAYS)),
  ]);
  return (await read())?.key ?? "";
}

const KNOWN_SOURCES: readonly (readonly [RegExp, string])[] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X"],
  [/(^|\.)yelp\./, "Yelp"],
  [/(^|\.)tripadvisor\./, "Tripadvisor"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
];

/** Where a visit came from: the name in a link's ?utm_source, or the site it was on. Empty when it doesn't say, or it's this site. */
export function sourceOf(request: Request): string {
  const url = new URL(request.url);
  const tagged = url.searchParams.get("utm_source")?.trim();
  if (tagged && /^[\w .-]{1,40}$/.test(tagged)) return KNOWN_SOURCES.find(([, name]) => name.toLowerCase() === tagged.toLowerCase())?.[1] ?? tagged;
  try {
    const { hostname } = new URL(request.headers.get("Referer") ?? "");
    if (!hostname || hostname === url.hostname) return "";
    return KNOWN_SOURCES.find(([pattern]) => pattern.test(hostname))?.[1] ?? hostname.replace(/^www\./, "").slice(0, 80);
  } catch {
    return "";
  }
}

export interface Insights {
  /** Every day of the period, those without a visit too, oldest first. */
  readonly days: readonly { readonly day: string; readonly visits: number; readonly views: number }[];
  readonly visits: number;
  readonly views: number;
  /** Of all visits, those on a phone. */
  readonly phones: number;
  /** The same number of days before, to compare with. */
  readonly before: { readonly visits: number; readonly views: number };
  readonly pages: readonly { readonly path: string; readonly views: number }[];
  /** An empty name for visits that don't say. */
  readonly sources: readonly { readonly name: string; readonly visits: number }[];
}

/** The figures for the last `length` days, today included. */
export async function readInsights(db: Database, timezone: string, length: number, now = Date.now()): Promise<Insights> {
  const today = localDate(now, timezone);
  const from = addDays(today, 1 - length);
  const start = addDays(from, -length);
  const [visits, views, phones, pages, sources] = await Promise.all([
    db.prepare("SELECT day, visits AS count FROM insights_visits WHERE kind = 'all' AND value = '' AND day BETWEEN ? AND ?").bind(start, today).all<{ day: string; count: number }>(),
    db.prepare("SELECT day, SUM(views) AS count FROM insights_pages WHERE day BETWEEN ? AND ? GROUP BY day").bind(start, today).all<{ day: string; count: number }>(),
    db.prepare("SELECT SUM(visits) AS count FROM insights_visits WHERE kind = 'device' AND value = 'phone' AND day BETWEEN ? AND ?").bind(from, today).first<{ count: number | null }>(),
    db.prepare("SELECT path, SUM(views) AS views FROM insights_pages WHERE day BETWEEN ? AND ? GROUP BY path ORDER BY 2 DESC, path LIMIT 12").bind(from, today).all<{ path: string; views: number }>(),
    db.prepare("SELECT value AS name, SUM(visits) AS visits FROM insights_visits WHERE kind = 'source' AND day BETWEEN ? AND ? GROUP BY value ORDER BY 2 DESC, value LIMIT 12").bind(from, today).all<{ name: string; visits: number }>(),
  ]);
  const visitsOn = new Map(visits.results.map((row) => [row.day, row.count]));
  const viewsOn = new Map(views.results.map((row) => [row.day, row.count]));
  const days = Array.from({ length }, (_, index) => {
    const day = addDays(from, index);
    return { day, visits: visitsOn.get(day) ?? 0, views: viewsOn.get(day) ?? 0 };
  });
  const sum = (rows: readonly { readonly day: string; readonly count: number }[], before: boolean) => rows.reduce((total, row) => (row.day < from === before ? total + row.count : total), 0);
  return {
    days,
    visits: sum(visits.results, false),
    views: sum(views.results, false),
    phones: phones?.count ?? 0,
    before: { visits: sum(visits.results, true), views: sum(views.results, true) },
    pages: pages.results.map((row) => ({ ...row })),
    sources: sources.results.map((row) => ({ ...row })),
  };
}

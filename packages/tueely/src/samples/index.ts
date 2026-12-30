/**
 * Sample content for a new site or a demo: `tueely sample`. It fills every
 * module the site has with a made-up business's menu, photos, orders,
 * posts and the rest, dated around today, so each page and the admin look
 * the way they do in use. The business is a restaurant, whatever kind of
 * site it's for: the words around it are the preset's.
 */
import type { ResolvedSite } from "../core/index.js";
import { sampleClock, type SampleClock } from "./clock.js";
import { fit, fitTables, type SamplePhotos } from "./fit.js";
import { restaurantSample } from "./restaurant.js";
import { emptySql, insertSql, tablesIn, type SampleTable } from "./sql.js";

/** A made-up business: what goes in each module's tables. */
export interface Sample {
  /** Settings, by key. Only those the site has go in. */
  readonly settings: (clock: SampleClock) => Readonly<Record<string, unknown>>;
  /** Rows, by module name. "core" is always there. */
  readonly modules: Readonly<Record<string, (clock: SampleClock, site: ResolvedSite) => readonly SampleTable[]>>;
}

/** The sample's tables for the modules a site has, with links to its own pages and only the photos it has. */
export function sampleTables(site: ResolvedSite, now: number, photos: SamplePhotos = null): SampleTable[] {
  const clock = sampleClock(now, site.site.timezone);
  const settings = Object.entries(restaurantSample.settings(clock)).filter(([key]) => site.settings.has(key));
  return [
    { table: "core_settings", rows: settings.map(([key, value]) => ({ key, value: JSON.stringify(fit(value, site, photos)) })) },
    ...fitTables(
      Object.entries(restaurantSample.modules).flatMap(([name, tables]) => (site.has(name) ? tables(clock, site) : [])),
      site,
      photos,
    ),
  ];
}

export interface SampleSqlOptions {
  /** The moment its dates are counted from. Default now. */
  readonly now?: number;
  /** The sample's photos, recordings and other files the site has, as paths: "/photos/room.webp", "/audio/two-tones.mp3". The others are left out. Default: every one. */
  readonly photos?: ReadonlySet<string>;
  /**
   * The SQL of every migration the site has. When given, their tables are
   * emptied first: a demo starts over with today's dates. Everything in the
   * database goes, the sample's and anyone else's.
   */
  readonly replace?: readonly string[];
}

/** The whole sample as SQL. */
export function sampleSql(site: ResolvedSite, { now = Date.now(), photos, replace }: SampleSqlOptions = {}): string {
  const head = replace
    ? ["-- Sample content from `tueely sample --replace`: a made-up business, dated around the day this was made.", "-- It empties every table first. Never run it on a site with real orders or customers.", "", ...emptySql(tablesIn(replace))]
    : ["-- Sample content from `tueely sample`: a made-up business, dated around the day this was made.", "-- Rows whose id is taken are left alone, so it adds nothing twice and changes nothing you wrote."];
  return `${[...head, "", ...sampleTables(site, now, photos ?? null).flatMap(insertSql)].join("\n")}\n`;
}

// Opening hours as the owner set them in the admin, else as the site config
// has them. Ordering, bookings and the site's header all read them here.
import {
  addDays,
  formatDayHours,
  isLocalDate,
  localDate,
  parseDayHours,
  parseOpeningHours,
  WEEKDAYS,
  type OpeningHours,
  type SpecialDay,
  type WeeklyHours,
} from "../core/index.js";
import type { TueelyServerContext } from "./context.js";

export interface SiteHours {
  /** The weekly hours, or null when the site has none. */
  readonly week: WeeklyHours | null;
  /** Dates whose hours differ from the week, from today on. */
  readonly special: readonly SpecialDay[];
  /** Whether the weekly hours are the config's, not changed in the admin. */
  readonly fromConfig: boolean;
}

/** A special day as stored in the setting: the hours as text, like the config's. */
export interface StoredSpecialDay {
  readonly date: string;
  readonly hours: string;
  readonly note: string;
}

export async function getSiteHours(tueely: TueelyServerContext): Promise<SiteHours> {
  const [stored, specialStored] = await Promise.all([
    tueely.settings.get<OpeningHours | null>("core.hours"),
    tueely.settings.get<StoredSpecialDay[]>("core.specialHours"),
  ]);
  let week = tueely.site.openingHours;
  let fromConfig = true;
  if (stored && typeof stored === "object") {
    try {
      week = parseOpeningHours(stored);
      fromConfig = false;
    } catch {
      // Hours saved by an older version that this one can't read: keep the config's.
    }
  }
  return { week, special: readSpecialDays(specialStored ?? [], localDate(new Date(), tueely.site.site.timezone)), fromConfig };
}

/** The stored special days that are readable and not yet past, in date order. */
export function readSpecialDays(stored: readonly StoredSpecialDay[], today: string): SpecialDay[] {
  const days: SpecialDay[] = [];
  for (const entry of Array.isArray(stored) ? stored : []) {
    if (!entry || typeof entry.date !== "string" || !isLocalDate(entry.date) || entry.date < addDays(today, -1)) continue;
    try {
      days.push({ date: entry.date, ranges: parseDayHours(String(entry.hours ?? ""), entry.date), note: String(entry.note ?? "").slice(0, 80) });
    } catch {
      // Skip a day that can't be read rather than lose the rest.
    }
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

/** The weekly hours as text for the admin's form: each day as it would be typed. */
export function weekAsText(week: WeeklyHours | null): Record<string, string> {
  return Object.fromEntries(WEEKDAYS.map((day) => [day, week ? formatDayHours(week[day]) : "closed"]));
}

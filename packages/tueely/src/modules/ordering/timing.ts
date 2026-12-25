// When an order can be ready: as soon as possible, or a time the customer
// picks. All in the business's timezone, from its opening hours.
import { addDays, localDate, localMinutes, offsetMinutes, openingSpans, parseClockTime, zonedTime, type SpecialDay, type WeeklyHours } from "../../core/index.js";

const MINUTE = 60_000;

export interface TimingSettings {
  /** Minutes from ordering to ready. */
  readonly prepMinutes: number;
  /** Extra minutes when it's busy, set from the order board. */
  readonly busyMinutes: number;
  /** Minutes between the times customers can pick. */
  readonly slotMinutes: number;
  /** How many days ahead customers can order. 0 for today only. */
  readonly scheduleDays: number;
  /** Stop taking orders this many minutes before closing. */
  readonly lastOrderMinutes: number;
  /** Delivery: minutes to hand over to the driver, and per kilometre on the road. */
  readonly deliveryHandoffMinutes: number;
  readonly deliveryMinutesPerKm: number;
}

export interface Schedule {
  /** The opening hours. null when the site has none: orders can then be for any time. */
  readonly week: WeeklyHours | null;
  readonly special: readonly SpecialDay[];
  readonly timeZone: string;
}

/** A time of day some items can be ordered in, such as lunch from 11:00 to 15:00. */
export interface OrderWindow {
  readonly from: string;
  readonly until: string;
  /** What it's for, to explain: the category's name. */
  readonly name: string;
}

/** Minutes from ordering to ready (pickup) or at the door (delivery). */
export function leadMinutes(isDelivery: boolean, timing: TimingSettings, distanceKm = 0): number {
  const kitchen = timing.prepMinutes + timing.busyMinutes;
  return isDelivery ? kitchen + timing.deliveryHandoffMinutes + Math.ceil(distanceKm * timing.deliveryMinutesPerKm) : kitchen;
}

/** Whether a moment is inside every window, on the business's clock. Windows can run past midnight. */
export function withinWindows(instant: number, windows: readonly OrderWindow[], timeZone: string): boolean {
  if (windows.length === 0) return true;
  const minutes = localMinutes(instant, timeZone);
  return windows.every((window) => {
    const from = parseClockTime(window.from) ?? 0;
    const until = parseClockTime(window.until) ?? 1440;
    return until > from ? minutes >= from && minutes < until : minutes >= from || minutes < until;
  });
}

export type AsapCheck =
  | { readonly ok: true; readonly readyAt: number }
  | { readonly ok: false; readonly problem: "closed" | "lastOrders" | "window"; readonly window?: OrderWindow };

/**
 * The openings from yesterday to `days` days on, and the day after that:
 * one that goes on past midnight, into the hours of the next day, doesn't
 * end there. Without it a place that's always open would stop taking
 * orders for the last minutes of every day.
 */
function spans(schedule: Schedule, now: number, days: number): Array<{ start: number; end: number }> {
  const from = localDate(now, schedule.timeZone);
  if (!schedule.week) {
    // Always open: one span, from yesterday's start.
    return [{ start: zonedTime(addDays(from, -1), 0, schedule.timeZone), end: zonedTime(addDays(from, days + 1), 0, schedule.timeZone) }];
  }
  return openingSpans(schedule.week, schedule.timeZone, { from, days: days + 1, special: schedule.special });
}

/** Whether an order can be placed for as soon as possible now, and when it would be ready. */
export function asap(now: number, schedule: Schedule, timing: TimingSettings, { isDelivery, distanceKm = 0, windows = [] }: { isDelivery: boolean; distanceKm?: number; windows?: readonly OrderWindow[] }): AsapCheck {
  const current = spans(schedule, now, 1).find((span) => span.start <= now && now < span.end);
  if (!current) return { ok: false, problem: "closed" };
  if (now > current.end - timing.lastOrderMinutes * MINUTE) return { ok: false, problem: "lastOrders" };
  const readyAt = now + leadMinutes(isDelivery, timing, distanceKm) * MINUTE;
  const outside = windows.find((window) => !withinWindows(readyAt, [window], schedule.timeZone));
  if (outside) return { ok: false, problem: "window", window: outside };
  return { ok: true, readyAt };
}

export interface SlotDay {
  /** The local date, "2026-12-24". */
  readonly date: string;
  /** The times, as instants (milliseconds). */
  readonly slots: readonly number[];
}

/** The times a customer can pick, day by day. */
export function buildSlots(now: number, schedule: Schedule, timing: TimingSettings, { isDelivery, distanceKm = 0, windows = [] }: { isDelivery: boolean; distanceKm?: number; windows?: readonly OrderWindow[] }): SlotDay[] {
  const lead = leadMinutes(isDelivery, timing, distanceKm) * MINUTE;
  const step = Math.max(5, timing.slotMinutes) * MINUTE;
  const last = addDays(localDate(now, schedule.timeZone), timing.scheduleDays);
  const byDate = new Map<string, number[]>();
  // Round up to a step on the business's clock: 12:00, 12:15, wherever it is.
  const align = (instant: number) => {
    const offset = offsetMinutes(instant, schedule.timeZone) * MINUTE;
    return Math.ceil((instant + offset) / step) * step - offset;
  };
  for (const span of spans(schedule, now, timing.scheduleDays + 1)) {
    let cursor = align(Math.max(span.start + lead, now + lead));
    while (cursor <= span.end - timing.lastOrderMinutes * MINUTE + lead) {
      const date = localDate(cursor, schedule.timeZone);
      if (date <= last && cursor <= span.end && withinWindows(cursor, windows, schedule.timeZone)) {
        const list = byDate.get(date) ?? [];
        list.push(cursor);
        byDate.set(date, list);
      }
      cursor += step;
    }
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, slots]) => ({ date, slots: [...new Set(slots)].sort((a, b) => a - b) }));
}

/**
 * Whether a time the browser sent can be honoured: far enough ahead to
 * prepare, not too far, inside opening hours and any windows. Five
 * minutes' grace, for a customer who sat on the page a moment.
 */
export function isValidScheduledTime(instant: number, now: number, schedule: Schedule, timing: TimingSettings, options: { isDelivery: boolean; distanceKm?: number; windows?: readonly OrderWindow[] }): boolean {
  const lead = leadMinutes(options.isDelivery, timing, options.distanceKm) * MINUTE;
  const grace = 5 * MINUTE;
  if (!Number.isFinite(instant) || instant < now + lead - grace) return false;
  if (localDate(instant, schedule.timeZone) > addDays(localDate(now, schedule.timeZone), timing.scheduleDays)) return false;
  if (!withinWindows(instant, options.windows ?? [], schedule.timeZone)) return false;
  return spans(schedule, now, timing.scheduleDays + 1).some((span) => instant >= span.start + lead - grace && instant <= span.end);
}

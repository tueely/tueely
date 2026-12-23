// Dates for sample content, counted from today, so an event is always
// coming up and yesterday's orders are always yesterday's.
import { addDays, localDate, weekdayIndex, zonedTime } from "../core/index.js";

export interface SampleClock {
  readonly now: number;
  /** The local date `days` from today: day(0) is today, "2026-12-24". */
  day(days: number): string;
  /** The first date on this weekday (0 is Monday) at least `atLeast` days from today. */
  next(weekday: number, atLeast?: number): string;
  /** A time on the business's clock as an instant: at("2026-12-24", "19:30"). */
  at(date: string, time: string): string;
  /** An instant some minutes from now; negative for the past. */
  minutes(from: number): string;
  /** A number from 0 up to 1, the same every time for the same sample. */
  random(): number;
}

export function sampleClock(now: number, timeZone: string): SampleClock {
  const today = localDate(now, timeZone);
  let seed = 20_261;
  return {
    now,
    day: (days) => addDays(today, days),
    next(weekday, atLeast = 1) {
      let date = addDays(today, atLeast);
      while (weekdayIndex(date) !== weekday) date = addDays(date, 1);
      return date;
    },
    at(date, time) {
      const [hours = 0, minutes = 0] = time.split(":").map(Number);
      return new Date(zonedTime(date, hours * 60 + minutes, timeZone)).toISOString();
    },
    minutes: (from) => new Date(now + from * 60_000).toISOString(),
    random() {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed / 2_147_483_647;
    },
  };
}

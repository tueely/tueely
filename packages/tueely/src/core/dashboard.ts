/**
 * What a module puts on the admin's home page: figures, a chart, a list of
 * what's next. The admin draws them all the same way, and knows nothing
 * about any module.
 */
import type { ResolvedSite } from "./config.js";
import type { Database } from "./database.js";

export interface DashboardContext {
  readonly db: Database;
  readonly site: ResolvedSite;
  readonly now: number;
}

/** One number, with what it means. */
export interface DashboardFigure {
  readonly label: string;
  readonly value: string;
  /** A line under it, such as "34 orders". */
  readonly note?: string;
  /** Against an earlier period: "+12% on last week". `good` colours it; null leaves it plain. */
  readonly change?: { readonly text: string; readonly good: boolean | null };
  /** The last few values, oldest first, drawn as a small line. */
  readonly trend?: readonly number[];
  readonly href?: string;
}

/** A value for each day, drawn as columns. */
export interface DashboardChart {
  readonly title: string;
  /** What the values are, for the table a screen reader gets: "Sales". */
  readonly valueLabel: string;
  readonly points: readonly {
    /** Under the column: "24 Dec". */
    readonly label: string;
    readonly value: number;
    /** The value in words: "$1,240.50". */
    readonly text: string;
    /** A second line in the tooltip: "34 orders". */
    readonly note?: string;
  }[];
  /** How to write a value on the scale, from the biggest: 1240 → "$1.2K". Worked out on the server. */
  readonly scale: readonly { readonly value: number; readonly text: string }[];
  readonly href?: string;
}

/** What's next, or what just happened. */
export interface DashboardList {
  readonly title: string;
  readonly href?: string;
  /** Shown when there's nothing. */
  readonly empty: string;
  readonly rows: readonly {
    readonly id: string;
    readonly title: string;
    readonly detail?: string;
    /** On the right: a time, an amount, a count. */
    readonly aside?: string;
    readonly href?: string;
  }[];
}

export interface DashboardPart {
  readonly figures?: readonly DashboardFigure[];
  readonly chart?: DashboardChart;
  readonly lists?: readonly DashboardList[];
}

export interface DashboardSource {
  /** Only people with this permission see it. */
  readonly permission: string;
  readonly load: (context: DashboardContext) => Promise<DashboardPart>;
}

/** "+12%" from two periods, or null when there's nothing to compare with. */
export function percentChange(now: number, before: number): string | null {
  if (before <= 0) return null;
  const change = Math.round(((now - before) / before) * 100);
  return `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}%`;
}

/**
 * How a number compares with an earlier period, for a figure's `change`.
 * `say` puts the percentage in words. It's coloured only when it moved.
 */
export function changeSince(now: number, before: number, say: (percent: string) => string = (percent) => percent): DashboardFigure["change"] | null {
  const percent = percentChange(now, before);
  return percent === null ? null : { text: say(percent), good: percent === "0%" ? null : now > before };
}

/** Up to four round steps from 0 to at least `highest`, for a chart's scale: 0, 500, 1000, 1500. */
export function scaleSteps(highest: number): number[] {
  if (highest <= 0) return [0, 1];
  const rough = highest / 3;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((times) => times * size).find((candidate) => candidate >= rough) ?? 10 * size);
  const whole = step < 10 ? Math.ceil(step) : step;
  const steps = [0];
  while (steps[steps.length - 1]! < highest) steps.push(steps[steps.length - 1]! + whole);
  return steps;
}

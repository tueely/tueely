// Figures and charts for the admin. One series, one colour: what a column
// means is in the title, its value is in the tooltip and in the table under it.
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "react-router";
import type { DashboardChart, DashboardFigure } from "../core/index.js";
import { Disclosure } from "../ui/index.js";

const WIDE = { 1: "lg:col-span-12", 2: "lg:col-span-6", 3: "lg:col-span-4", 4: "lg:col-span-3" } as const;

/**
 * Classes for boxes in a 12-column grid that leave no row half empty,
 * however many there are: 5 go three and two, 7 go four and three.
 */
export function fullRows(count: number): string[] {
  const rows = Math.ceil(count / 4);
  const sizes = Array.from({ length: rows }, (_, row) => Math.floor(count / rows) + (row < count % rows ? 1 : 0));
  const wide = sizes.flatMap((size) => Array.from({ length: size }, () => WIDE[size as 1 | 2 | 3 | 4]));
  return wide.map((look, index) => `${count % 2 === 1 && index === count - 1 ? "col-span-12" : "col-span-6"} ${look}`);
}

/** One number: what it is, the number, and how it compares. */
export function FigureTile({ figure }: { readonly figure: DashboardFigure }) {
  const body = (
    <>
      <span className="text-sm font-semibold text-muted-foreground">{figure.label}</span>
      <span className="mt-1.5 flex items-end justify-between gap-4">
        <span className="text-[1.375rem] font-bold leading-none tracking-[-0.02em] [font-stretch:92%] sm:text-[1.75rem]">{figure.value}</span>
        {figure.trend && figure.trend.length > 1 ? <Sparkline values={figure.trend} /> : null}
      </span>
      <span className="mt-2 flex flex-wrap gap-x-2 text-[0.8125rem] leading-snug text-muted-foreground">
        {figure.change ? (
          <span className={`font-semibold ${figure.change.good === null ? "" : figure.change.good ? "text-success" : "text-danger"}`}>{figure.change.text}</span>
        ) : null}
        {figure.note ? <span>{figure.note}</span> : null}
      </span>
    </>
  );
  const look = "flex h-full flex-col p-4 sm:p-6";
  return figure.href ? (
    <Link to={figure.href} className={`${look} transition-colors hover:bg-muted/60`}>
      {body}
    </Link>
  ) : (
    <div className={look}>{body}</div>
  );
}

/** Figures side by side, as one block. */
export function Figures({ figures }: { readonly figures: readonly DashboardFigure[] }) {
  const widths = fullRows(figures.length);
  return (
    <div className="grid grid-cols-12 gap-px overflow-hidden rounded-[min(var(--radius-card),1rem)] border border-border bg-border">
      {figures.map((figure, index) => (
        <div key={figure.label} className={`bg-card ${widths[index]}`}>
          <FigureTile figure={figure} />
        </div>
      ))}
    </div>
  );
}

/** The last few values as a small line, with a dot on the latest. The number beside it says the rest, and all of it where there's no room. */
export function Sparkline({ values }: { readonly values: readonly number[] }) {
  const highest = Math.max(...values, 1);
  const point = (value: number, index: number) => [3 + (index / (values.length - 1)) * 82, 25 - (value / highest) * 22] as const;
  const points = values.map(point);
  const [x, y] = points[points.length - 1]!;
  return (
    <svg viewBox="0 0 88 28" aria-hidden="true" className="h-7 w-22 shrink-0 overflow-visible max-sm:hidden">
      <polyline points={points.map((pair) => pair.map((part) => part.toFixed(1)).join(",")).join(" ")} fill="none" stroke="var(--color-chart)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x} cy={y} r={4} fill="var(--color-chart)" stroke="var(--color-card)" strokeWidth={2} />
    </svg>
  );
}

export interface ColumnChartProps {
  readonly chart: Omit<DashboardChart, "title" | "href">;
  /** What the chart shows, for people who can't see it. */
  readonly label: string;
  /** "Show as a table", and the first column's heading: "Day". */
  readonly words: { readonly table: string; readonly day: string };
}

/** A column for each day. Point at one, or move along with the arrow keys, for its value. */
export function ColumnChart({ chart, label, words }: ColumnChartProps) {
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const { points, scale } = chart;
  const top = scale[scale.length - 1]?.value || 1;
  if (points.length === 0) return null;
  const active = at === null ? null : points[at];

  const follow = (event: PointerEvent) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box) return;
    setAt(Math.min(points.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * points.length))));
  };
  const step = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    setAt((current) => Math.min(points.length - 1, Math.max(0, (current ?? (by > 0 ? -1 : points.length)) + by)));
  };
  // Labels under a few columns, evenly spread, the last one always. Half as many where the chart is narrow.
  const every = Math.ceil(points.length / 7);
  const fromLast = (index: number) => points.length - 1 - index;

  return (
    <div className="@container">
      <div className="flex gap-3">
        <div aria-hidden="true" className="type-figures relative h-56 w-12 shrink-0 text-right text-xs text-muted-foreground">
          {scale.map((mark) => (
            <span key={mark.value} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(mark.value / top) * 100}%` }}>
              {mark.text}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            ref={plot}
            role="group"
            tabIndex={0}
            aria-label={label}
            aria-describedby={`${id}-value`}
            onPointerMove={follow}
            onPointerDown={follow}
            onPointerLeave={() => setAt(null)}
            onKeyDown={step}
            onBlur={() => setAt(null)}
            className="relative flex h-56 touch-pan-y items-end"
          >
            {scale.map((mark) => (
              <span key={mark.value} aria-hidden="true" className={`absolute inset-x-0 border-t ${mark.value === 0 ? "border-muted-foreground/40" : "border-border"}`} style={{ bottom: `${(mark.value / top) * 100}%` }} />
            ))}
            {points.map((point, index) => (
              <span key={point.label} aria-hidden="true" className="relative flex h-full flex-1 items-end justify-center px-px">
                <span
                  className={`w-full max-w-6 rounded-t-[4px] bg-chart transition-opacity ${at !== null && at !== index ? "opacity-45" : ""}`}
                  // Anything above nothing is at least a sliver, so a quiet day doesn't look like a closed one.
                  style={{ height: point.value > 0 ? `max(${(point.value / top) * 100}%, 3px)` : 0 }}
                />
              </span>
            ))}
            {active && at !== null ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 z-10 min-w-32 rounded-[min(var(--radius-control),0.625rem)] bg-ink px-3.5 py-2.5 text-ink-foreground shadow-lg"
                style={at < points.length / 2 ? { left: `calc(${((at + 1) / points.length) * 100}% + 0.5rem)` } : { right: `calc(${(1 - at / points.length) * 100}% + 0.5rem)` }}
              >
                <p className="type-figures text-base font-bold leading-tight">{active.text}</p>
                <p className="mt-0.5 whitespace-nowrap text-[0.8125rem] leading-snug opacity-80">
                  {active.label}
                  {active.note ? `, ${active.note}` : ""}
                </p>
              </div>
            ) : null}
          </div>
          <div aria-hidden="true" className="flex h-6 items-end text-xs text-muted-foreground">
            {points.map((point, index) => (
              <span key={point.label} className="relative h-full flex-1">
                {fromLast(index) % every === 0 ? (
                  <span className={`absolute bottom-0 whitespace-nowrap ${index === points.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"} ${fromLast(index) % (every * 2) === 0 ? "" : "hidden @lg:inline"}`}>{point.label}</span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p id={`${id}-value`} aria-live="polite" className="sr-only">
        {active ? `${active.label}: ${active.text}${active.note ? `, ${active.note}` : ""}` : ""}
      </p>
      <Disclosure label={words.table} className="mt-4 text-sm">
        <div className="mt-3 max-h-72 overflow-y-auto">
          <table className="w-full max-w-md">
            <thead className="text-left text-[0.8125rem] text-muted-foreground">
              <tr>
                <th scope="col" className="py-1.5 pr-4 font-semibold">
                  {words.day}
                </th>
                <th scope="col" className="py-1.5 pr-4 text-right font-semibold">
                  {chart.valueLabel}
                </th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody className="type-figures">
              {points.map((point) => (
                <tr key={point.label} className="border-t border-border">
                  <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                    {point.label}
                  </th>
                  <td className="py-1.5 pr-4 text-right font-semibold">{point.text}</td>
                  <td className="py-1.5 text-muted-foreground">{point.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </div>
  );
}

export interface BarListProps {
  readonly rows: readonly { readonly id: string; readonly label: string; readonly value: number; readonly text: string; readonly note?: string }[];
  /** Shown when there are no rows. */
  readonly empty: string;
  /** A long list on a wide panel reads better in two, the first half on the left. */
  readonly columns?: 1 | 2;
}

/** What there's most of, as bars with their words: best sellers, visits by page. */
export function BarList({ rows, empty, columns = 1 }: BarListProps) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const highest = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className={`grid gap-x-12 gap-y-3.5 ${columns === 2 ? "lg:grid-flow-col lg:grid-cols-2 lg:grid-rows-[repeat(var(--rows),auto)]" : ""}`} style={{ "--rows": Math.ceil(rows.length / 2) } as CSSProperties}>
      {rows.map((row) => (
        <li key={row.id} className="min-w-0">
          <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
            <span className="min-w-0 truncate font-medium">{row.label}</span>
            <span className="type-figures shrink-0">
              <span className="font-bold">{row.text}</span>
              {row.note ? <span className="ml-2 text-sm text-muted-foreground">{row.note}</span> : null}
            </span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-2 rounded-[4px] bg-muted">
            <div className="h-full rounded-r-[4px] bg-chart" style={{ width: `${Math.max(1.5, (row.value / highest) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

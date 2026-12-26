// One day's opening hours, as boxes for the times. The form sends them the
// way the config writes them: "11:30-14:30, 17:00-22:00", or "closed".
import type { ReactNode } from "react";
import { IconButton, IconPlus, IconTrash, Input } from "../ui/index.js";

export interface DayTimes {
  readonly open: boolean;
  readonly ranges: ReadonlyArray<{ readonly from: string; readonly to: string }>;
}

export interface HoursFieldWords {
  readonly open: string;
  readonly closed: string;
  readonly from: string;
  readonly to: string;
  readonly addTime: string;
  readonly removeTime: string;
}

const USUAL = { from: "09:00", to: "17:00" };

/** Reads "11:30-14:30, 17:00-22:00" into boxes. Midnight at the end of the day is 00:00 in a time box. */
export function readDayTimes(text: string): DayTimes {
  const ranges = [...text.matchAll(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g)].map(([, from = "", to = ""]) => ({ from: from.padStart(5, "0"), to: to === "24:00" ? "00:00" : to.padStart(5, "0") }));
  return ranges.length > 0 ? { open: true, ranges } : { open: false, ranges: [USUAL] };
}

/** The other way round, for the form. */
export function writeDayTimes({ open, ranges }: DayTimes): string {
  const written = ranges.filter((range) => range.from && range.to).map((range) => `${range.from}-${range.to === "00:00" ? "24:00" : range.to}`);
  return open && written.length > 0 ? written.join(", ") : "closed";
}

export interface HoursFieldProps {
  /** The field the form sends. */
  readonly name: string;
  /** The day: "Monday". */
  readonly label: string;
  /** Leave the day's name off, where something else says it. */
  readonly hideLabel?: boolean;
  readonly value: DayTimes;
  readonly onChange: (value: DayTimes) => void;
  readonly words: HoursFieldWords;
  /** At the end of the row. */
  readonly children?: ReactNode;
}

/** A day on one row: its name, whether it's open, and from when to when. */
export function HoursField({ name, label, hideLabel = false, value, onChange, words, children }: HoursFieldProps) {
  const setRange = (index: number, part: "from" | "to", time: string) => onChange({ ...value, ranges: value.ranges.map((range, at) => (at === index ? { ...range, [part]: time } : range)) });
  const box = "type-figures w-31! px-2.5! max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-34!";
  return (
    <div className={`grid items-start gap-x-4 gap-y-1 ${hideLabel ? "sm:grid-cols-[7rem_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[7rem_7rem_minmax(0,1fr)_auto]"}`}>
      <input type="hidden" name={name} value={writeDayTimes(value)} />
      {hideLabel ? null : <span className="flex h-11 items-center font-semibold">{label}</span>}
      <label className="flex h-11 cursor-pointer items-center gap-3 text-sm max-sm:flex-row-reverse">
        <input type="checkbox" role="switch" checked={value.open} aria-label={`${label}: ${words.open}`} onChange={(event) => onChange({ ...value, open: event.target.checked })} className="switch-box" />
        <span className={value.open ? "font-medium" : "text-muted-foreground"}>{value.open ? words.open : words.closed}</span>
      </label>
      <div className="grid gap-2 max-sm:col-span-full">
        {value.open
          ? value.ranges.map((range, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input type="time" required value={range.from} aria-label={`${label}, ${words.from}`} onChange={(event) => setRange(index, "from", event.target.value)} className={box} />
                <span aria-hidden="true" className="text-muted-foreground">
                  –
                </span>
                <Input type="time" required value={range.to} aria-label={`${label}, ${words.to}`} onChange={(event) => setRange(index, "to", event.target.value)} className={box} />
                {value.ranges.length > 1 ? (
                  <IconButton aria-label={`${words.removeTime}: ${range.from}–${range.to}`} onClick={() => onChange({ ...value, ranges: value.ranges.filter((_, at) => at !== index) })} className="-mx-1">
                    <IconTrash className="size-4.5" />
                  </IconButton>
                ) : null}
                {index === value.ranges.length - 1 && value.ranges.length < 4 ? (
                  <IconButton aria-label={`${label}: ${words.addTime}`} title={words.addTime} onClick={() => onChange({ ...value, ranges: [...value.ranges, { from: "", to: "" }] })} className="-mx-1">
                    <IconPlus className="size-4.5" />
                  </IconButton>
                ) : null}
              </div>
            ))
          : null}
      </div>
      {children}
    </div>
  );
}

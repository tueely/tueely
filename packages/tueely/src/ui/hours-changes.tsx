// Holidays and other dates whose hours differ from the week, from getSiteData's hours.changes.
import type { HoursView } from "../core/index.js";

export interface HoursChangesProps {
  readonly hours: HoursView;
  /** The heading. Default: none, for a list under the hours table. */
  readonly title?: string;
  readonly className?: string;
}

export function HoursChanges({ hours, title, className }: HoursChangesProps) {
  if (hours.changes.length === 0) return null;
  return (
    <div className={className}>
      {title ? <p className="mb-2 font-bold">{title}</p> : null}
      <ul className="grid gap-2.5 text-[0.9375rem]">
        {hours.changes.map((day) => (
          <li key={day.date} className="flex justify-between gap-x-6">
            <span>
              <span className={day.isToday ? "font-bold" : "font-semibold"}>{day.name}</span>
              {day.note ? <span className="block text-sm opacity-80">{day.note}</span> : null}
            </span>
            <span className={`type-figures shrink-0 ${day.isToday ? "font-bold" : ""}`}>{day.hours}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

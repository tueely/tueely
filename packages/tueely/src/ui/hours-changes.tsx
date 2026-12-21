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
      {title ? <p className="mb-1 text-sm font-semibold text-foreground">{title}</p> : null}
      <ul className="text-sm">
        {hours.changes.map((day) => (
          <li key={day.date} className={`py-0.5 ${day.isToday ? "font-semibold text-foreground" : ""}`}>
            <span>{day.name}</span>
            {day.note ? <span className="text-muted-foreground"> ({day.note})</span> : null}
            <span>: {day.hours}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

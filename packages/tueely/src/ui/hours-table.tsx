// The week's opening hours, from getSiteData's hours.
import type { DayView, HoursView } from "../core/index.js";

export interface HoursTableProps {
  readonly hours: HoursView;
  readonly className?: string;
}

/** Every day on its own row, Monday first, today marked, each opening on its own line. */
export function HoursTable({ hours, className }: HoursTableProps) {
  return (
    <table className={`w-full max-w-md text-[0.9375rem] ${className ?? ""}`}>
      <caption className="sr-only">{hours.title}</caption>
      <tbody>
        {hours.week.map((day) => (
          <tr key={day.day} aria-current={day.isToday ? "date" : undefined} className={`border-b border-current/12 last:border-0 ${day.isToday ? "font-bold" : ""}`}>
            <th scope="row" className="py-2.5 pr-6 text-left align-top font-[inherit]">
              {day.name}
            </th>
            <td className="type-figures py-2.5 text-right">
              {day.lines.map((line, index) => (
                <span key={index} className="block">
                  {line}
                </span>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The week in as few lines as it takes: days next to each other with the same hours share one. */
export function HoursLines({ hours, className }: HoursTableProps) {
  const groups: DayView[][] = [];
  for (const day of hours.week) {
    const last = groups[groups.length - 1];
    if (last && last[0]!.hours === day.hours) last.push(day);
    else groups.push([day]);
  }
  return (
    <dl className={`grid gap-2 ${className ?? ""}`}>
      {groups.map((days) => (
        <div key={days[0]!.day}>
          <dt className="font-semibold">{days.length === 1 ? days[0]!.name : `${days[0]!.name} – ${days[days.length - 1]!.name}`}</dt>
          {days[0]!.lines.map((line, index) => (
            <dd key={index} className="type-figures">
              {line}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

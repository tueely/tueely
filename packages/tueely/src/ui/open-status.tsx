// "Open now, until 10:00 p.m.": whether the business is open, from getSiteData's hours.status.
import type { HoursStatus } from "../core/index.js";

export interface OpenStatusProps {
  readonly status: HoursStatus;
  readonly className?: string;
}

export function OpenStatus({ status, className }: OpenStatusProps) {
  return (
    <p data-open-status="" className={`flex flex-wrap items-baseline gap-x-1.5 text-sm ${className ?? ""}`}>
      <span aria-hidden="true" className={`mr-0.5 size-2.5 shrink-0 self-center rounded-full ${status.open ? "bg-success ring-3 ring-success/25" : "bg-current opacity-45"}`} />
      <span className="font-semibold">{status.label}</span>
      {status.detail ? <span className="opacity-80">{status.detail}</span> : null}
      {status.note ? <span className="opacity-80">({status.note})</span> : null}
    </p>
  );
}

// "Open now · until 10:00 p.m.": whether the business is open, from getSiteData's hours.status.
import type { HoursStatus } from "../core/index.js";

export interface OpenStatusProps {
  readonly status: HoursStatus;
  readonly className?: string;
}

export function OpenStatus({ status, className }: OpenStatusProps) {
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-sm ${className ?? ""}`}>
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${status.open ? "bg-primary" : "bg-muted-foreground"}`} />
      <span className="font-medium text-foreground">{status.label}</span>
      {status.detail ? (
        <>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <span className="text-muted-foreground">{status.detail}</span>
        </>
      ) : null}
      {status.note ? <span className="text-muted-foreground">({status.note})</span> : null}
    </p>
  );
}

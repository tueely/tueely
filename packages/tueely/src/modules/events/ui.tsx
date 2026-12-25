// import { EventTicket } from "tueely/events/ui"
// An event as a ticket: the date on the stub, what it is on the rest.
import { Link } from "react-router";
import { Badge, Photo } from "../../ui/index.js";
import type { EventCard } from "./server.js";

export function EventTicket({ event, photo = true, className }: { readonly event: EventCard; readonly photo?: boolean; readonly className?: string }) {
  return (
    <article
      className={`ticket-stub group relative grid grid-cols-[var(--stub)_minmax(0,1fr)] rounded-card on-card [--stub:5.75rem] sm:[--stub:8.5rem] ${event.photo && photo ? "lg:grid-cols-[var(--stub)_minmax(0,1fr)_18rem]" : ""} ${className ?? ""}`}
    >
      <time dateTime={event.startsAt} className={`grid content-center justify-items-center gap-1 rounded-l-card py-6 text-center ${event.isOff ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground in-[.tone-brand]:bg-ink in-[.tone-brand]:text-ink-foreground"}`}>
        <span className="font-semibold">{event.tile.weekday}</span>
        <span className="type-number text-5xl leading-[0.95] sm:text-6xl">{event.tile.day}</span>
        <span className="font-semibold">{event.tile.month}</span>
      </time>
      <div className="flex min-w-0 flex-col justify-center gap-2 px-5 py-6 sm:px-8 sm:py-8">
        <h3 className={`text-xl font-bold leading-snug sm:text-2xl ${event.isOff ? "line-through decoration-2" : ""}`}>
          <Link to={event.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
            {event.title}
          </Link>
        </h3>
        {event.summary ? <p className="max-w-xl leading-relaxed text-muted-foreground">{event.summary}</p> : null}
        <p className="type-figures mt-1 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[0.9375rem] font-semibold">
          <span>{event.time}</span>
          <span>{event.price}</span>
          {event.note ? <Badge tone={event.isOff ? "danger" : "accent"}>{event.note}</Badge> : null}
        </p>
      </div>
      {event.photo && photo ? <Photo src={event.photo.src} alt="" className="hidden h-full rounded-r-card lg:block" /> : null}
    </article>
  );
}

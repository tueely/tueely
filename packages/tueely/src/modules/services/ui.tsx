// import { ServiceIndex, ServiceCards, ServiceRows, WeekBoard } from "tueely/services/ui"
// What the business does, in the ways a page can show it: set big with the
// photo of the one you're on beside it, as cards whose parts line up, as a
// price list, or by the day of the week.
import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import type { NavLink, Weekday } from "../../core/index.js";
import { buttonClass, Photo, SiteLink } from "../../ui/index.js";
import { linesOnCard, type Availability } from "./details.js";

/** Whether there's room, or that it's over. */
export interface ServiceStatus {
  readonly kind: Exclude<Availability, ""> | "over";
  readonly text: string;
}

/** "Monday and Wednesday", "5:00 – 6:30 p.m.", "Girls". Any of them can be empty. */
export interface TimeView {
  readonly id: string;
  readonly days: string;
  /** For several on the same days, when each begins: "4:00, 5:00 or 7:00 p.m." */
  readonly time: string;
  /** Those several, each with its end. Empty for one. */
  readonly each: readonly string[];
  readonly note: string;
}

/** From serviceView(site, service) in the page's loader. */
export interface ServiceView {
  readonly id: string;
  readonly href: string;
  readonly name: string;
  readonly summary: string;
  /** "Ages 5 to 12" */
  readonly audience: string;
  readonly price: string;
  readonly duration: string | null;
  readonly dates: string | null;
  readonly times: readonly TimeView[];
  /** "And 3 more", when a card hasn't room for them all. */
  readonly moreTimes: string | null;
  readonly status: ServiceStatus | null;
  readonly action: NavLink | null;
  /** A time to come, beside an action that leads elsewhere: see serviceVisit. */
  readonly visit: NavLink | null;
  readonly photo: { readonly src: string; readonly alt: string } | null;
}

/** From weekOf(site, services). */
export interface WeekView {
  readonly title: string;
  /** "Today" */
  readonly today: string;
  /** The days with something on. `short` is "Mon". */
  readonly days: readonly { readonly day: Weekday; readonly name: string; readonly short: string; readonly isToday: boolean; readonly entries: readonly WeekEntry[] }[];
  /** The day to open with where they're shown one at a time. */
  readonly start: Weekday;
}

export interface WeekEntry {
  readonly id: string;
  readonly time: string;
  readonly name: string;
  /** What this time is, or else who it's for: "Beginners", "Ages 5 to 12". Can be empty. */
  readonly note: string;
  readonly href: string;
}

const DOTS: Readonly<Record<ServiceStatus["kind"], string>> = {
  open: "bg-success",
  few: "bg-primary",
  waitlist: "border-2 border-current",
  soon: "border-2 border-primary",
  full: "bg-current opacity-45",
  over: "bg-current opacity-45",
};

/** "A few places left", with a dot that says it too. */
export function RoomLeft({ status, className }: { readonly status: ServiceStatus; readonly className?: string }) {
  return (
    <p className={`inline-flex items-center gap-2 text-[0.9375rem] font-semibold ${className ?? ""}`}>
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${DOTS[status.kind]}`} />
      {status.text}
    </p>
  );
}

/** Days and times with more letters than this don't fit beside each other in a narrow place. */
const LONG_TIME = 38;

/** Its days and times, one to a line. Where there's no room for one of them beside its days, they're all under theirs. */
export function TimeLines({ dates, times, more, className }: { readonly dates: string | null; readonly times: readonly TimeView[]; /** What to say of those that aren't here. */ readonly more?: string | null; readonly className?: string }) {
  if (!dates && times.length === 0) return null;
  const isLong = times.some((time) => time.days.length + time.time.length > LONG_TIME);
  return (
    <ul className={`@container text-[0.9375rem] leading-snug *:border-t *:border-border *:py-2.5 ${className ?? ""}`}>
      {dates ? <li className="type-figures font-semibold">{dates}</li> : null}
      {times.map((time) => (
        <li key={time.id} className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 ${isLong ? "@max-[27rem]:grid @max-[27rem]:justify-start" : ""}`}>
          <span className="font-semibold">{time.days || time.note}</span>
          {time.time ? <span className="type-figures">{time.time}</span> : null}
          {time.days && time.note ? <span className="basis-full text-muted-foreground">{time.note}</span> : null}
        </li>
      ))}
      {more ? <li className="text-muted-foreground">{more}</li> : null}
    </ul>
  );
}

export function ServiceIndex({ services }: { readonly services: readonly ServiceView[] }) {
  const pictured = services.filter((service) => service.photo);
  const [at, setAt] = useState(pictured[0]?.id ?? null);
  return (
    <div className={`grid items-start gap-x-[clamp(2rem,6vw,6rem)] ${pictured.length > 0 ? "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
      <ul className="border-t-2 border-foreground">
        {services.map((service) => (
          <li
            key={service.id}
            className={`group relative grid gap-x-5 border-b border-border py-5 sm:gap-x-8 sm:py-7 ${service.photo ? "grid-cols-[minmax(0,1fr)_6.5rem] sm:grid-cols-[minmax(0,1fr)_11rem] lg:grid-cols-1" : ""}`}
            onPointerEnter={() => (service.photo ? setAt(service.id) : null)}
            onFocus={() => (service.photo ? setAt(service.id) : null)}
          >
            <div>
              {/* The price stands at the end of the name's line. On a phone it's under it, on one line with who it's for. */}
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-8 sm:gap-y-2">
                <h3 className="display-md basis-full">
                  <Link to={service.href} prefetch="intent" className="decoration-[0.06em] underline-offset-[0.12em] after:absolute after:inset-0 group-hover:underline">
                    {service.name}
                  </Link>
                </h3>
                <p className="type-figures font-bold sm:text-lg">{service.price}</p>
                {service.audience || service.status ? (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:col-span-2">
                    {service.audience ? <p className="max-sm:text-muted-foreground sm:font-semibold">{service.audience}</p> : null}
                    {service.status ? <RoomLeft status={service.status} /> : null}
                  </div>
                ) : null}
              </div>
              {service.summary ? <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
            </div>
            {service.photo ? <Photo src={service.photo.src} alt="" className="aspect-square w-full self-start rounded-photo sm:aspect-[4/3] lg:hidden" /> : null}
          </li>
        ))}
      </ul>
      {pictured.length > 0 ? (
        // As tall as the list, so both end on one line. Beside a long list it's a photo's height, and stays in view.
        <div className="hidden min-h-[22rem] self-stretch [contain:size] lg:block">
          <div className="sticky top-clear aspect-[4/5] max-h-[min(100%,calc(100dvh-9rem))] w-full overflow-hidden rounded-photo">
            {pictured.map((service) => (
              <Photo key={service.id} src={service.photo!.src} alt={service.id === at ? service.photo!.alt : ""} className={`absolute! inset-0 h-full transition-opacity duration-300 ${service.id === at ? "" : "opacity-0"}`} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * How wide each card is, so that no row has a hole in it. Three go in a row;
 * what's left over makes the first cards bigger, two to a row. On a tablet
 * it's two to a row, with the first across both when the number is odd.
 */
function cardWidth(index: number, count: number): string {
  const over = count % 3;
  const isWide = index < (over === 1 ? 4 : over);
  return `${isWide ? "lg:col-span-3" : "lg:col-span-2"} ${index === 0 && count % 2 === 1 ? "sm:max-lg:col-span-2" : ""}`;
}

/** On a phone more cards than this are a long way down. */
const FEW = 3;

/**
 * Cards whose parts line up across a row, whatever the photos' shapes and
 * however much was written about each. One by itself lies on its side, and
 * takes the whole width. `isBrief` is for a page that leads to them, like the
 * home page: on a phone, more than a few are a line each, with a small photo.
 */
export function ServiceCards({ services, isBrief = false }: { readonly services: readonly ServiceView[]; readonly isBrief?: boolean }) {
  const pictured = services.some((service) => service.photo);
  const inLines = isBrief && services.length > FEW;
  const [only] = services.length === 1 ? services : [];
  if (only) {
    return (
      <div className={`group relative grid items-center gap-x-[clamp(2rem,5vw,5rem)] gap-y-6 ${only.photo ? "lg:grid-cols-2" : "max-w-2xl"}`}>
        {only.photo ? <Photo src={only.photo.src} alt="" className="aspect-[3/2] rounded-photo" /> : null}
        <div>
          <CardHead service={only} />
          <CardText service={only} />
          <CardTimes service={only} className="mt-6" />
          <CardFoot service={only} />
        </div>
      </div>
    );
  }
  return (
    <ul className={`-mb-14 grid gap-x-6 sm:grid-cols-2 lg:-mb-16 lg:grid-cols-6 lg:gap-x-8 ${inLines ? "max-sm:mb-0 max-sm:border-t-2 max-sm:border-foreground" : ""}`}>
      {services.map((service, index) => (
        // The rows are the whole grid's: see grid-rows-subgrid. The space between two rows of cards is under each card, the last ones too, or their parts wouldn't line up.
        <li
          key={service.id}
          className={`group relative grid content-start grid-rows-subgrid pb-14 lg:pb-16 ${pictured ? "row-span-5" : "row-span-4"} ${cardWidth(index, services.length)} ${inLines ? `max-sm:row-span-1 max-sm:grid-rows-[auto_auto_1fr] max-sm:gap-x-5 max-sm:border-b max-sm:border-border max-sm:py-5 ${pictured ? "max-sm:grid-cols-[minmax(0,1fr)_clamp(5rem,26vw,6.5rem)]" : ""}` : ""}`}
        >
          {pictured ? (
            <Photo
              src={service.photo?.src}
              alt=""
              name={service.name}
              cover
              className={`mb-5 aspect-[3/2] rounded-photo ${index === 0 && services.length % 2 === 1 ? "sm:max-lg:aspect-[2/1]" : ""} ${inLines ? "max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1 max-sm:mb-0 max-sm:aspect-square max-sm:self-start" : ""}`}
            />
          ) : null}
          <CardHead service={service} />
          <CardText service={service} className={inLines ? "max-sm:line-clamp-2 max-sm:text-[0.9375rem] max-sm:leading-normal" : ""} />
          <CardTimes service={service} className={`mt-5 ${inLines ? "max-sm:hidden" : ""}`} />
          <CardFoot service={service} inLine={inLines} />
        </li>
      ))}
    </ul>
  );
}

function CardHead({ service }: { readonly service: ServiceView }) {
  return (
    <div>
      <h3 className="display-sm">
        <Link to={service.href} prefetch="intent" className="decoration-[0.06em] underline-offset-[0.12em] after:absolute after:inset-0 group-hover:underline">
          {service.name}
        </Link>
      </h3>
      {service.audience || service.status ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          {service.audience ? <p className="font-semibold">{service.audience}</p> : null}
          {service.status ? <RoomLeft status={service.status} /> : null}
        </div>
      ) : null}
    </div>
  );
}

const CardText = ({ service, className = "" }: { readonly service: ServiceView; readonly className?: string }) => (
  <div>{service.summary ? <p className={`mt-2 line-clamp-4 leading-relaxed text-muted-foreground ${className}`}>{service.summary}</p> : null}</div>
);

/** When it's on. The row is there without any too, or the ones after it would move up. */
const CardTimes = ({ service, className }: { readonly service: ServiceView; readonly className: string }) => (
  <div className={className}>
    <TimeLines dates={service.dates} times={service.times.slice(0, linesOnCard(service.times.length))} more={service.moreTimes} />
  </div>
);

/** What it costs, and the way to have it. In a line on a phone it's only what it costs. */
const CardFoot = ({ service, inLine = false }: { readonly service: ServiceView; readonly inLine?: boolean }) => (
  <div className={`flex min-h-11 flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t-2 border-foreground pt-3.5 ${inLine ? "max-sm:min-h-0 max-sm:border-0 max-sm:pt-2" : ""}`}>
    <p className="type-figures">
      <span className={`text-lg font-bold ${inLine ? "max-sm:text-base" : ""}`}>{service.price}</span>
      {service.duration ? <span className="ml-3 text-muted-foreground">{service.duration}</span> : null}
    </p>
    <Go action={service.action} className={inLine ? "max-sm:hidden" : ""} />
  </div>
);

const Go = ({ action, className = "" }: { readonly action: NavLink | null; readonly className?: string }) =>
  action ? (
    <SiteLink href={action.href} className={`${buttonClass("secondary", "sm")} relative z-10 ${className}`}>
      {action.label}
    </SiteLink>
  ) : null;

/** A price list: a line for each, with everything there is to know before asking. */
export function ServiceRows({ services }: { readonly services: readonly ServiceView[] }) {
  return (
    <ul className="border-t-2 border-foreground">
      {services.map((service) => (
        <li key={service.id} className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-8 gap-y-3 border-b border-border py-6">
          <div className="min-w-0">
            <h3 className="text-xl font-bold leading-snug">
              <Link to={service.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                {service.name}
              </Link>
            </h3>
            {service.audience ? <p className="mt-0.5 font-semibold">{service.audience}</p> : null}
          </div>
          <div className="text-right">
            <p className="type-figures text-lg font-bold leading-7">{service.price}</p>
            {service.duration ? <p className="type-figures text-muted-foreground">{service.duration}</p> : null}
          </div>
          {service.summary ? <p className="col-span-full -mt-1 max-w-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
          <TimeLines dates={service.dates} times={service.times} className="col-span-full max-w-md" />
          {service.action || service.status ? (
            <div className="col-span-full flex flex-wrap items-center gap-x-5 gap-y-2">
              <Go action={service.action} />
              {service.status ? <RoomLeft status={service.status} /> : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The week, a column for each day with something on. Where they don't fit beside each other it's a day at a time, from today, with the others a press away. */
export function WeekBoard({ week }: { readonly week: WeekView }) {
  const [chosen, setChosen] = useState(week.start);
  const at = week.days.some((day) => day.day === chosen) ? chosen : week.start;
  // Two are read quicker under each other than chosen between.
  const isChoice = week.days.length > 2;
  return (
    <>
      {isChoice ? (
        <div role="group" aria-label={week.title} className="mb-7 flex gap-1.5 lg:hidden">
          {week.days.map((day) => (
            <button
              key={day.day}
              type="button"
              aria-label={day.name}
              aria-pressed={day.day === at}
              onClick={() => setChosen(day.day)}
              className={`type-label relative min-h-12 min-w-0 flex-1 rounded-control border text-[0.9375rem] transition-colors ${day.day === at ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:border-foreground"}`}
            >
              {day.short}
              {day.isToday ? <span aria-hidden="true" className="absolute inset-x-0 bottom-1.5 mx-auto size-1.5 rounded-full bg-primary" /> : null}
            </button>
          ))}
        </div>
      ) : null}
      <ol className="grid gap-x-6 gap-y-9 lg:grid-cols-[repeat(var(--days),minmax(0,1fr))]" style={{ "--days": Math.max(3, week.days.length) } as CSSProperties}>
        {week.days.map((day) => (
          <li key={day.day} className={`border-t-2 pt-3 ${day.isToday ? "border-primary" : "border-foreground"} ${isChoice && day.day !== at ? "max-lg:hidden" : ""}`}>
            <h3 className="display-xs mb-1">
              {day.name}
              {day.isToday ? <span className="type-label ml-2.5 inline-block font-sans text-sm leading-none! normal-case tracking-normal text-link">{week.today}</span> : null}
            </h3>
            <ul>
              {day.entries.map((entry) => (
                <li key={entry.id} className="group relative border-t border-border py-3.5 first:border-0">
                  {entry.time ? <p className="type-figures text-[0.9375rem]">{entry.time}</p> : null}
                  <p className="mt-0.5 font-bold leading-snug">
                    <Link to={entry.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                      {entry.name}
                    </Link>
                  </p>
                  {entry.note ? <p className="mt-0.5 text-[0.9375rem] leading-snug text-muted-foreground">{entry.note}</p> : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Services the way the owner chose for the whole site: see the setting "services.layout". */
export type ServiceLayout = "list" | "cards";

export interface ServiceListProps {
  readonly id: string;
  readonly name: string | null;
  readonly description: string;
  readonly services: readonly ServiceView[];
  readonly layout: ServiceLayout;
  /** The only one under it has the same name, so the heading is left to screen readers. */
  readonly isSaid?: boolean;
}

/** A list of services under its heading, which has its address on the page: "/services#colour". As a price list the heading is beside it, with a photo; over cards it's above. */
export function ServiceList({ id, name, description, services, layout, isSaid = false }: ServiceListProps) {
  const photo = services.find((service) => service.photo)?.photo;
  const heading: ReactNode = name ? (
    <h2 id={`${id}-title`} className={isSaid ? "sr-only" : "display-lg"}>
      {name}
    </h2>
  ) : null;
  const named = name ? { id, "aria-labelledby": `${id}-title` } : {};
  if (layout === "cards") {
    return (
      <section {...named} className="scroll-mt-24">
        {heading ? (
          <div className={isSaid ? "" : "mb-8 lg:mb-10"}>
            {heading}
            {description ? <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted-foreground">{description}</p> : null}
          </div>
        ) : null}
        <ServiceCards services={services} />
      </section>
    );
  }
  return (
    <section {...named} className={`grid scroll-mt-24 items-start gap-x-16 gap-y-8 ${(name && !isSaid) || photo ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]" : ""}`}>
      {name || photo ? (
        <div className="grid gap-6 lg:sticky lg:top-clear">
          {heading ? (
            <div>
              {heading}
              {description ? <p className="mt-3 max-w-md text-lg leading-relaxed text-muted-foreground">{description}</p> : null}
            </div>
          ) : null}
          {photo ? <Photo src={photo.src} alt={photo.alt} className="aspect-[4/3] rounded-photo" /> : null}
        </div>
      ) : null}
      <ServiceRows services={services} />
    </section>
  );
}

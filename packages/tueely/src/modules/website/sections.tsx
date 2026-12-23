// The home page's own sections. The ones about what a module does (events,
// reviews, posts) are drawn by that module's own components.
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ContactView, HoursView, NavLink } from "../../core/index.js";
import {
  buttonClass,
  HoursChanges,
  HoursTable,
  IconCalendarDays,
  IconChevronRight,
  IconClock,
  IconMail,
  IconMapPin,
  IconPhone,
  IconShoppingBag,
  Markdown,
  MoreLink,
  OpenStatus,
  Photo,
  Questions,
  SectionHeading,
} from "../../ui/index.js";
import { PunchCard } from "../loyalty/ui.js";
import { ReviewQuote } from "../reviews/ui.js";
import type { ReviewView } from "../reviews/server.js";
import type { HomeStory } from "./home.js";

/** A section with its heading, its space, and the way to the rest. */
export function HomeBlock({ title, link, children, tone = "plain", id }: { readonly title: string; readonly link?: NavLink | null; readonly children: ReactNode; readonly tone?: "plain" | "muted" | "soft" | "ink"; readonly id: string }) {
  const tones = { plain: "", muted: "bg-muted", soft: "bg-primary-soft", ink: "on-ink" };
  return (
    <section aria-labelledby={`${id}-title`} className={`section-pad ${tones[tone]}`}>
      <div className="site-width">
        <SectionHeading title={<span id={`${id}-title`}>{title}</span>} link={link ?? null} />
        {children}
      </div>
    </section>
  );
}

export interface TodayFact {
  readonly kind: "open" | "order" | "event" | "place" | "phone";
  readonly text: string;
  readonly detail: string | null;
  readonly href: string | null;
}

const FACT_ICONS = { open: IconClock, order: IconShoppingBag, event: IconCalendarDays, place: IconMapPin, phone: IconPhone };

/** What someone on their way wants to know, right now. */
export function Today({ facts }: { readonly facts: readonly TodayFact[] }) {
  if (facts.length === 0) return null;
  const columns = ["", "", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-2 lg:grid-cols-4"][Math.min(facts.length, 4)];
  return (
    <div className="site-width pt-8 lg:pt-10">
      <ul className={`grid divide-y divide-border border-b border-border sm:gap-x-8 sm:divide-y-0 ${columns}`}>
        {facts.slice(0, 4).map((fact) => {
          const Icon = FACT_ICONS[fact.kind];
          const body = (
            <>
              <Icon className="mt-0.5 size-5.5 shrink-0 text-link" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-snug">{fact.text}</span>
                {fact.detail ? <span className="block text-[0.9375rem] leading-snug text-muted-foreground">{fact.detail}</span> : null}
              </span>
              {fact.href ? <IconChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" /> : null}
            </>
          );
          const look = "group flex gap-3.5 py-4 sm:py-6";
          return (
            <li key={fact.kind}>
              {!fact.href ? (
                <div className={look}>{body}</div>
              ) : /^(https?:|tel:)/.test(fact.href) ? (
                <a href={fact.href} className={look} {...(fact.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  {body}
                </a>
              ) : (
                <Link to={fact.href} className={look}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The story: a statement said big, a little more under it, and two photos. */
export function Story({ story }: { readonly story: HomeStory }) {
  const [first, second] = story.photos;
  return (
    <section className="section-pad overflow-hidden">
      <div className={`site-width grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-12 ${first ? "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" : ""}`}>
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(1.875rem,1.35rem+2.2vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.022em]">{story.title}</h2>
          {story.text ? <Markdown text={story.text} className="mt-7 max-w-xl text-muted-foreground" /> : null}
          {story.link ? <MoreLink {...story.link} className="mt-8" /> : null}
        </div>
        {first ? (
          <div className={second ? "grid grid-cols-[1.35fr_1fr] items-end gap-3 sm:gap-5" : ""}>
            <Photo src={first.src} alt={first.alt} className={`rounded-photo ${second ? "aspect-[4/5]" : "aspect-[5/4]"}`} />
            {second ? <Photo src={second.src} alt={second.alt} className="aspect-[3/4] rounded-photo lg:-mb-12" /> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** What people say: one said big, two more beside it. */
export function ReviewsBlock({ title, link, reviews }: { readonly title: string; readonly link: NavLink | null; readonly reviews: readonly ReviewView[] }) {
  const [lead, ...rest] = reviews;
  if (!lead) return null;
  return (
    <HomeBlock id="reviews" title={title} link={link} tone="muted">
      <div className={`grid gap-x-[clamp(2rem,6vw,6rem)] gap-y-14 ${rest.length > 0 ? "lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}`}>
        <ReviewQuote review={lead} size="lead" />
        {rest.length > 0 ? (
          <div className="grid content-start gap-10 *:border-t-2 *:border-foreground *:pt-6">
            {rest.map((review) => (
              <ReviewQuote key={review.id} review={{ ...review, reply: null }} />
            ))}
          </div>
        ) : null}
      </div>
    </HomeBlock>
  );
}

export interface RewardsProps {
  readonly title: string;
  /** The name on the card. */
  readonly site: string;
  readonly stamps: number;
  /** Already on the card in the picture, so it's clear what it is. */
  readonly stamped: number;
  readonly label: string;
  readonly text: string;
  readonly rule: string;
  readonly next: string;
  readonly reward: string;
  readonly action: NavLink;
}

/** The stamp card, and what filling it gets. */
export function Rewards({ title, site, stamps, stamped, label, text, rule, next, reward, action }: RewardsProps) {
  return (
    <section aria-labelledby="loyalty-title" className="overflow-hidden bg-primary-soft">
      <div className="site-width section-pad grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-12 lg:grid-cols-2">
        <div>
          <h2 id="loyalty-title" className="display-lg">
            {title}
          </h2>
          <p className="mt-5 max-w-lg text-xl leading-relaxed">{text}</p>
          <p className="mt-2 max-w-lg text-lg leading-relaxed opacity-75">{rule}</p>
          <Link to={action.href} className={`${buttonClass("ink", "lg")} mt-8`}>
            {action.label}
          </Link>
        </div>
        <PunchCard name={site} stamps={Math.min(stamped, stamps - 1)} total={stamps} label={label} className="max-w-xl lg:rotate-3">
          <span className="block text-sm">{next}</span>
          <span className="block text-lg font-bold first-letter:uppercase">{reward}</span>
        </PunchCard>
      </div>
    </section>
  );
}

/** A few questions, beside their heading. */
export function QuestionsBlock({ title, link, items }: { readonly title: string; readonly link: NavLink | null; readonly items: readonly { readonly id: string; readonly question: string; readonly answer: ReactNode }[] }) {
  return (
    <section aria-labelledby="faq-title" className="section-pad">
      <div className="site-width grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div>
          <h2 id="faq-title" className="display-lg">
            {title}
          </h2>
          {link ? <MoreLink {...link} className="mt-6" /> : null}
        </div>
        <Questions items={items} />
      </div>
    </section>
  );
}

export interface VisitProps {
  readonly title: string;
  readonly contact: ContactView | null;
  readonly hours: HoursView | null;
  readonly photo?: { readonly src: string; readonly alt: string } | null;
  readonly actions?: readonly NavLink[];
}

/** Where it is, when it's open, how to reach it. */
export function Visit({ title, contact, hours, photo, actions = [] }: VisitProps) {
  if (!contact && !hours) return null;
  const line = "flex items-start gap-3.5 text-lg font-semibold leading-snug underline-offset-4 hover:underline";
  return (
    <section aria-labelledby="visit-title" className="on-ink">
      <div className={photo ? "lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : ""}>
        <div className={`section-pad site-width grid gap-x-14 gap-y-12 md:grid-cols-2 ${photo ? "lg:mr-0 lg:max-w-[56rem] lg:pr-14" : ""}`}>
          <div>
            <h2 id="visit-title" className="display-lg">
              {title}
            </h2>
            {contact ? (
              <address className="mt-8 grid gap-4 not-italic">
                {contact.address ? (
                  <a href={contact.address.mapUrl} target="_blank" rel="noopener noreferrer" className={line}>
                    <IconMapPin className="mt-0.5 size-5.5 shrink-0" />
                    <span className="max-w-[18ch] text-balance">{contact.address.text}</span>
                  </a>
                ) : null}
                {contact.phone ? (
                  <a href={contact.phone.href} className={line}>
                    <IconPhone className="mt-0.5 size-5.5 shrink-0" />
                    {contact.phone.text}
                  </a>
                ) : null}
                {contact.email ? (
                  <a href={contact.email.href} className={line}>
                    <IconMail className="mt-0.5 size-5.5 shrink-0" />
                    <span className="break-all">{contact.email.text}</span>
                  </a>
                ) : null}
              </address>
            ) : null}
            {actions.length > 0 ? (
              <p className="mt-9 flex flex-wrap gap-3">
                {actions.slice(0, 2).map((action, index) => (
                  <Link key={action.href} to={action.href} className={buttonClass(index === 0 ? "primary" : "outline", "lg")}>
                    {action.label}
                  </Link>
                ))}
              </p>
            ) : null}
          </div>
          {hours ? (
            <div>
              <OpenStatus status={hours.status} className="mb-4 text-lg!" />
              <HoursTable hours={hours} className="text-base!" />
              <HoursChanges hours={hours} className="mt-5 max-w-md text-ink-foreground/80" />
            </div>
          ) : null}
        </div>
        {photo ? <Photo src={photo.src} alt={photo.alt} className="aspect-[4/3] lg:aspect-auto lg:h-full" /> : null}
      </div>
    </section>
  );
}

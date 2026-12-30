// How a page's sections look. The ones about what a module does (events,
// reviews, posts) are drawn by that module's own components.
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ContactView, HoursView, NavLink } from "../../core/index.js";
import { slugify } from "../../core/index.js";
import {
  buttonClass,
  EmailText,
  EmbedBox,
  HoursChanges,
  HoursTable,
  IconCalendarDays,
  IconChevronRight,
  IconClock,
  IconMail,
  IconMapPin,
  IconPhone,
  IconShoppingBag,
  keepNames,
  Markdown,
  MoreLink,
  OpenStatus,
  Photo,
  Questions,
  SectionHeading,
  SiteLink,
  usePageTops,
} from "../../ui/index.js";
import { Cover, LiveStrip, PlayButton, PostCards, SayingBoard, Shelf, TrackList, WholeWeek } from "../channels/ui.js";
import { LeadPost, PostRows } from "../blog/ui.js";
import { FeaturedItems } from "../catalog/ui.js";
import { EventTicket } from "../events/ui.js";
import { FormView } from "../forms/ui.js";
import { PhotoAccordion, PhotoGrid } from "../gallery/ui.js";
import { GivingPicker, Goals, WayList } from "../giving/ui.js";
import { PunchCard } from "../loyalty/ui.js";
import { NewsletterForm } from "../newsletter/ui.js";
import { ReviewQuote } from "../reviews/ui.js";
import { ServiceCards, ServiceIndex, WeekBoard } from "../services/ui.js";
import { FlyerFeature, Flyers } from "../sharing/ui.js";
import type { HomeStory } from "./home.js";
import { People } from "./people.js";
import type { SectionPhoto, SectionView } from "./section-data.js";
import type { SectionItem, SectionLink, SectionTone } from "./section.js";

/** What lies behind a section. Everything in it follows: see tone-ink in theme.css. */
const TONES: Readonly<Record<SectionTone, string>> = { plain: "", muted: "bg-muted", soft: "bg-primary-soft", brand: "tone-brand", ink: "tone-ink" };

/** The space between two halves of a section. */
const HALVES = "gap-x-[clamp(2rem,6vw,6rem)]";

/** Every section of a page, in order. `underTitle` when they start right below the page's title, which has left its own space. */
export function Sections({ sections, underTitle = false }: { readonly sections: readonly SectionView[]; readonly underTitle?: boolean }) {
  const tops = usePageTops();
  const all = sections.map((section) => <Section key={section.id} section={section} />);
  return underTitle && sections[0]?.tone === "plain" ? <div className={tops === "painted" ? "[&>section:first-child]:pt-0" : "[&>section:first-child]:pt-4 lg:[&>section:first-child]:pt-10"}>{all}</div> : all;
}

function Section({ section }: { readonly section: SectionView }) {
  switch (section.kind) {
    case "today":
      return <Today facts={section.facts} />;
    case "story":
      return <Story story={section.story} />;
    case "text":
      return <TextBlock section={section} />;
    case "call":
      return <Call section={section} />;
    case "cards":
      return (
        <Block section={section} text={section.text}>
          <Cards items={section.items} />
          <Links links={section.links} className="mt-10 lg:mt-12" />
        </Block>
      );
    case "steps":
      return <Steps section={section} />;
    case "photos":
      return (
        <Block section={section} text={section.text}>
          {section.photos.length > 2 ? <PhotoGrid photos={section.photos} words={section.words} /> : <Pair photos={section.photos} />}
        </Block>
      );
    case "video":
      return (
        <Block section={section} text={section.text}>
          <VideoBox section={section} />
        </Block>
      );
    case "featured":
      return (
        <Block section={section}>
          <FeaturedItems {...section.featured} />
        </Block>
      );
    case "services":
      return (
        <Block section={section}>{section.layout === "cards" ? <ServiceCards services={section.services} isBrief /> : <ServiceIndex services={section.services} />}</Block>
      );
    case "timetable":
      return (
        <Block section={section}>
          <WeekBoard week={section.week} />
        </Block>
      );
    case "events":
      return (
        <Block section={section}>
          <div className="grid gap-4 lg:gap-5">
            {section.events.map((event) => (
              <EventTicket key={event.id} event={event} />
            ))}
          </div>
        </Block>
      );
    case "reviews": {
      const [lead, ...rest] = section.reviews;
      return lead ? (
        <Block section={section}>
          <div className={`grid gap-y-14 ${HALVES} ${rest.length > 0 ? "lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}`}>
            <ReviewQuote review={lead} size="lead" />
            {rest.length > 0 ? (
              <div className="grid content-start gap-10 *:border-t-2 *:border-foreground *:pt-6">
                {rest.map((review) => (
                  <ReviewQuote key={review.id} review={{ ...review, reply: null }} />
                ))}
              </div>
            ) : null}
          </div>
        </Block>
      ) : null;
    }
    case "blog": {
      const [lead, ...rest] = section.posts;
      return (
        <Block section={section}>
          {lead ? <LeadPost post={lead} /> : null}
          {rest.length > 0 ? <PostRows posts={rest} className="mt-14 lg:mt-20" /> : null}
        </Block>
      );
    }
    case "gallery":
      return (
        <Block section={section} wide={section.photos.length > 3}>
          <PhotoAccordion photos={section.photos} className={section.photos.length > 3 ? "" : "max-lg:-mx-[clamp(1.25rem,4vw,3.5rem)] lg:px-0"} />
        </Block>
      );
    case "people":
      return (
        <Block section={section}>
          <People people={section.people} />
        </Block>
      );
    case "faq":
      return (
        <Beside section={section} link={section.link}>
          <Questions items={section.faqs.map((faq) => ({ id: faq.id, question: faq.question, answer: <Markdown text={faq.answer} className="text-base!" /> }))} />
        </Beside>
      );
    case "form":
      return (
        <Beside section={section} text={section.text}>
          <FormView form={section.form} />
        </Beside>
      );
    case "channels": {
      const { page, shelf, posts, queue, all, live, words } = section;
      const isAlone = posts.length === 0 && shelf.length === 0;
      const strips = live.map((entry) => <LiveStrip key={entry.page.href} live={entry} named={page === null} className={isAlone ? "" : "mb-9"} />);
      return page && queue.length > 0 ? (
        <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
          <div className={`site-width grid items-center gap-y-9 ${HALVES} sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]`}>
            <Cover of={page} className="w-full sm:max-w-md lg:row-span-2" />
            <div className="min-w-0 lg:self-end">
              <Heading section={section} />
              {section.text ? <Markdown text={section.text} className="mt-4 max-w-xl text-lg!" /> : null}
              <PlayButton tracks={queue} all={all} isNewest={page.isNewest} words={words} className="mt-7" />
            </div>
            <div className="min-w-0 sm:max-lg:col-span-2 lg:self-start">
              {strips}
              <TrackList posts={posts} queue={queue} all={all} words={words} />
              {section.link ? <MoreLink {...section.link} className="mt-7" /> : null}
            </div>
          </div>
        </section>
      ) : (
        <Block section={section} text={section.text}>
          {strips}
          {shelf.length > 0 ? (
            <Shelf pages={shelf} words={words} />
          ) : posts.length > 0 && posts.every((post) => post.kind === "sound") ? (
            // Recordings have nothing to show on a card. In a list they can be played.
            <TrackList posts={posts} words={words} mixed={page === null} />
          ) : posts.length > 0 ? (
            <PostCards posts={posts} words={words} mixed={page === null} />
          ) : null}
        </Block>
      );
    }
    case "live":
      return (
        <Block section={section} text={section.text}>
          <WholeWeek week={section.week} words={section.words} most={section.most} />
        </Block>
      );
    case "quotes": {
      const { saying, date, share, picture, link } = section;
      return (
        <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
          <div className="site-width">
            <SayingBoard saying={saying} sign={<Heading section={section} />} date={date} share={share} picture={picture} isBare>
              {link ? <MoreLink {...link} className="max-sm:mt-3 sm:ml-3" /> : null}
            </SayingBoard>
          </div>
        </section>
      );
    }
    case "giving": {
      const { giving } = section;
      const [goal] = giving.goals;
      if (!goal) {
        return (
          <Beside section={section} text={section.text} link={section.link}>
            {giving.amounts.length > 0 && giving.pay.length > 0 ? <GivingPicker giving={giving} /> : <WayList ways={[...giving.pay, ...giving.ways]} words={giving.words} />}
          </Beside>
        );
      }
      const links = section.links.length > 0 ? <Links links={section.links} className={giving.goals.length === 1 ? "mt-9" : ""} /> : null;
      if (section.title || section.text) {
        return (
          <Block section={section} text={section.text}>
            <Goals goals={giving.goals}>{links}</Goals>
          </Block>
        );
      }
      // With nothing written over it, the section is the goal's.
      const own = { ...section, title: goal.title };
      return (
        <section {...named(own)} className={`section-pad ${TONES[section.tone]}`}>
          <Goals goals={giving.goals} heading={<Heading section={own} />} className="site-width">
            {links}
          </Goals>
        </section>
      );
    }
    case "sharing": {
      const [flyer] = section.flyers;
      return flyer && section.flyers.length === 1 ? (
        <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
          <FlyerFeature flyer={flyer} className="site-width">
            <Heading section={section} />
            {section.text ? <Markdown text={section.text} className="mt-5 max-w-lg text-lg!" /> : null}
          </FlyerFeature>
        </section>
      ) : (
        <Block section={section} text={section.text}>
          <Flyers flyers={section.flyers} />
        </Block>
      );
    }
    case "newsletter":
      return (
        <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
          <div className={`site-width grid items-center gap-y-7 ${HALVES} lg:grid-cols-2`}>
            <div>
              <Heading section={section} />
              <Markdown text={section.text} className="mt-4 max-w-lg text-lg!" />
            </div>
            <NewsletterForm form={section.form} />
          </div>
        </section>
      );
    case "loyalty":
      return <Rewards section={section} {...section.rewards} />;
    case "visit":
      return <Visit section={section} {...section.visit} />;
  }
}

type Named = Pick<SectionView, "id" | "title" | "tone">;

/** A section's name for screen readers, and its address on the page: "/about#our-story". */
const named = ({ id, title }: Named) => (title ? { id: slugify(title) || id, "aria-labelledby": `${id}-title` } : { id });

function Heading({ section: { id, title }, size = "display-lg" }: { readonly section: Named; readonly size?: "display-lg" | "display-xl" }) {
  return title ? (
    <h2 id={`${id}-title`} className={size}>
      {title}
    </h2>
  ) : null;
}

/** A section under its heading, with the way to the rest beside that. With `wide`, what's in it goes from edge to edge of the window. */
function Block({ section, text, wide = false, children }: { readonly section: Named & Pick<SectionView, "link">; readonly text?: string; readonly wide?: boolean; readonly children: ReactNode }) {
  const { id, title, link } = section;
  return (
    <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
      <div className="site-width">
        {title ? <SectionHeading title={<span id={`${id}-title`}>{keepNames(title)}</span>} link={link} {...(text ? { text: <Markdown text={text} className="text-lg!" /> } : {})} /> : text ? <Markdown text={text} className="mb-10 max-w-2xl text-lg!" /> : null}
        {wide ? null : children}
      </div>
      {wide ? children : null}
    </section>
  );
}

/** A section beside its heading, for what's read or filled in from top to bottom. */
function Beside({ section, text, link = null, children }: { readonly section: Named; readonly text?: string; readonly link?: NavLink | null; readonly children: ReactNode }) {
  if (!section.title && !text && !link) {
    return (
      <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
        <div className="site-width">
          <div className="mx-auto max-w-[42rem]">{children}</div>
        </div>
      </section>
    );
  }
  return (
    <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
      <div className={`site-width grid gap-y-8 ${HALVES} lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]`}>
        <div className="lg:sticky lg:top-clear lg:self-start">
          <Heading section={section} />
          {text ? <Markdown text={text} className="mt-5 max-w-md text-muted-foreground" /> : null}
          {link ? <MoreLink {...link} className="mt-6" /> : null}
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

/** Up to two buttons: the first is what to do, the second what else. */
function Links({ links, className }: { readonly links: readonly SectionLink[]; readonly className?: string }) {
  if (links.length === 0) return null;
  return (
    <p className={`flex flex-wrap gap-3 ${className ?? ""}`}>
      {links.map((link, index) => (
        <SiteLink key={link.href + link.label} href={link.href} className={buttonClass(index === 0 ? "primary" : "outline", "lg")}>
          {link.label}
        </SiteLink>
      ))}
    </p>
  );
}

/** Words, with a photo on either side of them or with the heading beside them. */
function TextBlock({ section }: { readonly section: Extract<SectionView, { kind: "text" | "call" }> }) {
  const { text, photo, side, links, title } = section;
  const words = (
    <>
      {text ? <Markdown text={text} className={photo && title ? "mt-6" : ""} /> : null}
      <Links links={links} className="mt-8" />
    </>
  );
  return (
    <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
      {photo ? (
        <div className={`site-width grid items-center gap-y-9 ${HALVES} lg:grid-cols-2`}>
          <Photo src={photo.src} alt={photo.alt} className={`aspect-[4/3] rounded-photo lg:aspect-[1/1.02] ${side === "right" ? "lg:order-last" : ""}`} />
          <div className="max-w-[40rem]">
            <Heading section={section} />
            {words}
          </div>
        </div>
      ) : (
        <div className={`site-width grid gap-y-6 ${HALVES} ${title ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]" : ""}`}>
          <Heading section={section} />
          <div className="max-w-[44rem]">{words}</div>
        </div>
      )}
    </section>
  );
}

/** Something to do, said big on a block of colour. */
function Call({ section }: { readonly section: Extract<SectionView, { kind: "text" | "call" }> }) {
  const { text, photo, side, links } = section;
  const left = side === "left";
  return (
    <section {...named(section)} className={`${TONES[section.tone]} ${photo ? "lg:grid lg:grid-cols-2" : ""}`}>
      <div className={photo ? `site-width flex flex-col justify-center py-[clamp(3.25rem,2rem+5vw,7rem)] lg:max-w-[44rem] ${left ? "lg:ml-0 lg:pl-[clamp(2.5rem,5vw,5rem)]" : "lg:mr-0 lg:pr-[clamp(2.5rem,5vw,5rem)]"}` : `section-pad site-width grid items-end gap-y-7 ${HALVES} lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]`}>
        <Heading section={section} size={photo ? "display-lg" : "display-xl"} />
        {text || links.length > 0 ? (
          <div className={photo ? "mt-6" : "lg:pb-3"}>
            {text ? <Markdown text={text} className="max-w-lg text-lg! leading-relaxed!" /> : null}
            <Links links={links} className={text ? "mt-7" : ""} />
          </div>
        ) : null}
      </div>
      {photo ? <Photo src={photo.src} alt={photo.alt} className={`aspect-[4/3] lg:aspect-auto lg:min-h-[34rem] ${left ? "lg:order-first" : ""}`} /> : null}
    </section>
  );
}

/** How many across, so that no row is left with one on its own. */
const across = (count: number) => (count <= 4 ? count : [5, 6, 9].includes(count) ? 3 : 4);
const COLUMNS = ["", "", "sm:grid-cols-2", "sm:grid-cols-2 md:grid-cols-3", "sm:grid-cols-2 lg:grid-cols-4"];

/**
 * Tiles: a photo, a name, a few words, where it goes. Every photo is cut to
 * one shape, and the names, words and links of a row each start at the same
 * height, so tiles with unlike photos and texts still make one even set.
 */
export function Cards({ items }: { readonly items: readonly SectionItem[] }) {
  const pictured = items.some((item) => item.photo);
  // On a phone more than three are rows with a small photo, or it's a long way down.
  const isRows = pictured && items.length > 3;
  const rows = [pictured, true, items.some((item) => item.text), items.some((item) => item.link)].filter(Boolean).length;
  return (
    <ul className={`-mb-10 grid gap-x-5 lg:gap-x-7 ${COLUMNS[across(items.length)]}`} style={{ "--rows": rows } as React.CSSProperties}>
      {items.map((item, index) => {
        const { link } = item;
        return (
          <li
            key={index}
            className={`group relative content-start ${
              isRows ? "grid gap-x-5 max-sm:grid-cols-[6.5rem_minmax(0,1fr)] max-sm:border-t max-sm:border-border max-sm:py-5 sm:pb-10" : "grid pb-10"
            } sm:row-span-(--rows) sm:grid-rows-subgrid ${pictured ? "" : "border-t-2 border-foreground pt-5"}`}
          >
            {pictured ? (
              <Photo
                src={item.photo}
                alt={item.photoAlt}
                name={item.title}
                className={`rounded-photo ${isRows ? "self-start max-sm:row-span-3 max-sm:aspect-square sm:aspect-[4/3]" : "aspect-[4/3]"}`}
                imageClassName={link ? "transition-transform duration-500 ease-out group-hover:scale-[1.03]" : ""}
              />
            ) : null}
            <h3 className={`text-xl font-bold leading-snug ${pictured ? (isRows ? "sm:mt-4" : "mt-4") : ""}`}>
              {link && item.title ? (
                <SiteLink href={link.href} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {item.title}
                </SiteLink>
              ) : (
                item.title
              )}
            </h3>
            {item.text ? <Markdown text={item.text} className="mt-2 text-base! text-muted-foreground [&_a]:relative [&_a]:z-10" /> : rows > 2 ? <span className="max-sm:hidden" /> : null}
            {link ? (
              item.title ? (
                // The name is the link, for the keyboard and for screen readers. This says what it's for.
                <span aria-hidden="true" className="type-label mt-3 w-fit self-start border-b-2 border-current pb-0.5 text-[0.9375rem]">
                  {link.label}
                </span>
              ) : (
                <SiteLink href={link.href} className="type-label mt-3 w-fit self-start border-b-2 border-current pb-0.5 text-[0.9375rem] after:absolute after:inset-0">
                  {link.label}
                </SiteLink>
              )
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** What happens, in order: stops on a line. Up to four go across, more go down beside the heading. */
function Steps({ section }: { readonly section: Extract<SectionView, { kind: "cards" | "steps" }> }) {
  const { items, text, links } = section;
  const isAcross = items.length <= 4;
  const wide = ["", "", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4"][isAcross ? items.length : 0];
  const list = (
    <ol className={isAcross ? `grid lg:gap-x-8 ${wide}` : ""}>
      {items.map((item, index) => (
        <li
          key={index}
          className={`relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5 pb-10 last:pb-0 before:absolute before:bottom-2 before:left-6 before:top-14 before:w-0.5 before:-translate-x-1/2 before:bg-foreground/25 last:before:hidden ${
            isAcross ? "lg:block lg:pb-0 lg:before:bottom-auto lg:before:-right-6 lg:before:left-14 lg:before:top-6 lg:before:h-0.5 lg:before:w-auto lg:before:translate-x-0" : ""
          }`}
        >
          <span aria-hidden="true" className="type-number grid size-12 place-items-center rounded-full bg-primary text-2xl text-primary-foreground">
            {index + 1}
          </span>
          <div className={isAcross ? "pt-2 lg:pt-6" : "pt-2"}>
            {item.title ? <h3 className="text-xl font-bold leading-snug">{item.title}</h3> : null}
            {item.text ? <Markdown text={item.text} className="mt-2 max-w-xl text-base! text-muted-foreground" /> : null}
            {item.link ? (
              <SiteLink href={item.link.href} className="type-label mt-4 inline-block border-b-2 border-current pb-0.5 text-[0.9375rem]">
                {item.link.label}
              </SiteLink>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
  if (!isAcross) {
    return (
      <Beside section={section} text={text}>
        {list}
        <Links links={links} className="mt-10" />
      </Beside>
    );
  }
  return (
    <Block section={section} text={text}>
      {list}
      <Links links={links} className="mt-10 lg:mt-12" />
    </Block>
  );
}

/** One photo as wide as the page, or two side by side. */
function Pair({ photos }: { readonly photos: Extract<SectionView, { kind: "photos" }>["photos"] }) {
  return (
    <div className={`grid gap-4 lg:gap-6 ${photos.length > 1 ? "sm:grid-cols-2" : ""}`}>
      {photos.map((photo) => (
        <figure key={photo.id}>
          <Photo src={photo.imageUrl} alt={photo.alt} className={`rounded-photo ${photos.length > 1 ? "aspect-[4/3]" : "aspect-[4/3] sm:aspect-[2/1]"}`} />
          {photo.caption ? <figcaption className="mt-3 text-[0.9375rem] text-muted-foreground">{photo.caption}</figcaption> : null}
        </figure>
      ))}
    </div>
  );
}

/** A video, or a post from another site. Nothing is fetched from there until someone asks for it. */
function VideoBox({ section }: { readonly section: Extract<SectionView, { kind: "video" }> }) {
  const { href, embed, name, photo, words } = section;
  if (embed) return <EmbedBox href={href} embed={embed} title={name} poster={photo?.src ?? embed.poster} words={words} />;
  return <video controls preload="none" playsInline src={href} {...(photo ? { poster: photo.src } : {})} aria-label={name} className="aspect-video w-full rounded-photo bg-(--page-ink) object-cover" />;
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
              {/* One line on a phone, where four of these come before anything else on the page. */}
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 leading-snug sm:block">
                <span className="font-bold sm:block">{fact.text}</span>
                {fact.detail ? <span className="text-[0.9375rem] text-muted-foreground sm:block">{fact.detail}</span> : null}
              </span>
              {fact.href ? <IconChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" /> : null}
            </>
          );
          const look = "group flex gap-3.5 py-3 sm:py-6";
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
      <div className={`site-width grid items-center gap-y-12 ${HALVES} ${first ? "lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]" : ""}`}>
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

export interface RewardsProps {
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
function Rewards({ section, site, stamps, stamped, label, text, rule, next, reward, action }: RewardsProps & { readonly section: Named }) {
  return (
    <section {...named(section)} className={`overflow-hidden ${TONES[section.tone]}`}>
      <div className={`site-width section-pad grid items-center gap-y-12 ${HALVES} lg:grid-cols-2`}>
        <div>
          <Heading section={section} />
          <p className="mt-5 max-w-lg text-xl leading-relaxed">{text}</p>
          <p className="mt-2 max-w-lg text-lg leading-relaxed text-muted-foreground">{rule}</p>
          <Link to={action.href} className={`${buttonClass(section.tone === "soft" ? "ink" : "primary", "lg")} mt-8`}>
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

export interface VisitProps {
  readonly contact: ContactView | null;
  readonly hours: HoursView | null;
  readonly actions?: readonly NavLink[];
}

/** Where it is, when it's open, how to reach it. */
function Visit({ section, contact, hours, actions = [] }: VisitProps & { readonly section: Named }) {
  const line = "flex items-start gap-3.5 text-lg font-semibold leading-snug underline-offset-4 hover:underline";
  return (
    <section {...named(section)} className={`section-pad ${TONES[section.tone]}`}>
      <div className="site-width grid gap-x-14 gap-y-12 md:grid-cols-2">
        <div>
          <Heading section={section} />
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
                  <span className="wrap-anywhere">
                    <EmailText>{contact.email.text}</EmailText>
                  </span>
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
            <HoursChanges hours={hours} className="mt-5 max-w-md text-muted-foreground" />
          </div>
        ) : null}
      </div>
    </section>
  );
}

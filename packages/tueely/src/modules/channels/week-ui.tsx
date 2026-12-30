// When something is live. One thing on the page is painted: what's on now,
// or else what was said last about the times, or else what's next. The rest
// of the week is a list under it.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass, IconExternalLink, keepNames, Markdown, wholeWords } from "../../ui/index.js";
import type { LiveView } from "./views.js";
import type { LiveWeek, NewsView, NextView, SessionView } from "./week.js";

/** Words a page's loader gives: `wordsFor(site.t, WEEK_WORDS)`. */
export const WEEK_WORDS = ["channels.live.recorded", "channels.live.usual", "channels.live.none"] as const;
export type WeekWords = Readonly<Record<(typeof WEEK_WORDS)[number], string>>;

/** When, and beside it what. Both begin at the same place in a box and out of one: it's measured by the width around it. */
const ROW = "gap-x-[clamp(2rem,5cqw,5rem)] lg:grid-cols-[34cqw_minmax(0,1fr)]";
const BOXED = "gap-x-[clamp(2rem,5cqw,5rem)] rounded-[min(var(--radius-card),1.5rem)] p-6 sm:p-9 lg:grid-cols-[calc(34cqw-2.75rem)_minmax(0,1fr)] lg:p-11";

export interface PaintedProps {
  readonly sign: ReactNode;
  /** What the sign says, when it isn't only text: a long word in it makes it smaller. */
  readonly says?: string;
  /** Under the sign. */
  readonly small?: ReactNode;
  /** On something that's painted already, which brings a heading of its own for the sign. */
  readonly isBare?: boolean;
  readonly tone?: string;
  readonly children: ReactNode;
}

/** What it's about on the left, as big as a sign, and what there is to say about it beside that. */
export function Painted({ sign, says = typeof sign === "string" ? sign : "", small, isBare = false, tone = "tone-brand", children }: PaintedProps) {
  return (
    <div className="[container-type:inline-size]">
      <div className={`grid gap-y-6 ${isBare ? ROW : `${tone} ${BOXED}`}`}>
        <div className="[container-type:inline-size]">
          {isBare ? sign : <p className="display-lg text-balance" style={wholeWords(says)}>{sign}</p>}
          {small ? <p className="mt-2 text-lg font-medium">{small}</p> : null}
        </div>
        <div className="min-w-0 lg:pt-1.5">{children}</div>
      </div>
    </div>
  );
}

function Join({ join }: { readonly join: { readonly href: string; readonly label: string } | null }) {
  return join ? (
    <a href={join.href} target="_blank" rel="noopener noreferrer" className={`${buttonClass("primary", "lg")} mt-7 max-sm:w-full`}>
      {join.label}
      <IconExternalLink className="size-4.5" />
    </a>
  ) : null;
}

/** What's on, who it's by, and where what was recorded of it is. */
function What({ session, words: w, isBig = false }: { readonly session: SessionView; readonly words: WeekWords; readonly isBig?: boolean }) {
  return (
    <>
      <p className={`text-pretty font-bold leading-snug ${isBig ? "text-2xl sm:text-3xl" : "text-xl"}`} dir="auto">
        {keepNames(session.title)}
      </p>
      {session.text ? (
        <p className={`mt-1.5 max-w-2xl text-pretty leading-relaxed text-muted-foreground ${isBig ? "text-lg" : ""}`} dir="auto">
          {keepNames(session.text)}
        </p>
      ) : null}
      {session.page || session.lists.length > 0 ? (
        <p className={`flex flex-wrap gap-x-4 gap-y-1 ${isBig ? "mt-4 text-lg" : "mt-2.5"}`}>
          {session.page ? <ListLink {...session.page} /> : null}
          {session.lists.length > 0 ? (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              <span className="text-muted-foreground">{w["channels.live.recorded"]}</span>
              {session.lists.map((list) => (
                <ListLink key={list.href} {...list} />
              ))}
            </span>
          ) : null}
        </p>
      ) : null}
    </>
  );
}

const ListLink = ({ title, href }: { readonly title: string; readonly href: string }) => (
  <Link to={href} prefetch="intent" className="tap-box font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
    {title}
  </Link>
);

/** What was said last about the times. */
function News({ news, isPainted }: { readonly news: NewsView; readonly isPainted: boolean }) {
  const said = (
    <>
      <Markdown text={news.text} className={isPainted ? "text-xl leading-relaxed lg:text-2xl lg:leading-relaxed" : "text-lg leading-relaxed"} />
      {news.href ? (
        <a href={news.href} target="_blank" rel="noopener noreferrer" className="tap-box mt-5 inline-flex items-center gap-1.5 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
          {news.label}
          <IconExternalLink className="size-4" />
        </a>
      ) : null}
    </>
  );
  return isPainted ? (
    <Painted sign={news.day} small={news.posted}>
      {said}
    </Painted>
  ) : (
    <div className="[container-type:inline-size]">
      <div className={`grid gap-y-3 bg-muted ${BOXED}`}>
        <div>
          <p className="display-sm">{news.day}</p>
          <p className="mt-1">{news.posted}</p>
        </div>
        <div className="min-w-0">{said}</div>
      </div>
    </div>
  );
}

/** Sessions one after another, each under its day. */
export function SessionRows({ sessions, words, className }: { readonly sessions: readonly SessionView[]; readonly words: WeekWords; readonly className?: string }) {
  return (
    <ol className={`border-t-2 border-foreground [container-type:inline-size] ${className ?? ""}`}>
      {sessions.map((session, index) => {
        const before = sessions[index - 1];
        // What's on the same day is under the day's name.
        const isSameDay = before?.day === session.day && before.date === session.date;
        return (
          <li key={session.id} className={`grid gap-y-2 py-6 sm:grid-cols-[13rem_minmax(0,1fr)] lg:py-8 ${ROW} ${index === 0 ? "" : isSameDay ? "-mt-2 pt-0! lg:-mt-3" : "border-t border-border"}`}>
            <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1 lg:grid lg:grid-cols-[minmax(0,1fr)_8.5rem]">
              <span className={isSameDay ? "sr-only lg:not-sr-only lg:invisible" : ""}>
                <span className="display-sm">{session.day}</span>
                {session.date ? <span className="ml-3 text-muted-foreground sm:ml-0 sm:block">{session.date}</span> : null}
              </span>
              <time dateTime={session.at} className="type-figures text-xl font-bold">
                {session.time}
              </time>
            </p>
            <div className="min-w-0">
              <What session={session} words={words} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const joinOf = (live: LiveView | undefined, week: LiveWeek) => live?.join ?? week.join[0] ?? null;

/** What's next on one channel, in a line, on its own page. */
export function NextStrip({ next }: { readonly next: NextView }) {
  const { sign, text, link } = next;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 rounded-[min(var(--radius-card),1.5rem)] border-2 border-border p-5 sm:px-7">
      <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-baseline gap-x-7 gap-y-1.5">
        <p className="display-sm">{sign}</p>
        <p className="line-clamp-3 min-w-0 flex-1 basis-64 text-pretty text-lg font-semibold leading-snug" dir="auto">
          {keepNames(text)}
        </p>
      </div>
      {link?.isOutside ? (
        <a href={link.href} target="_blank" rel="noopener noreferrer" className={buttonClass("outline")}>
          {link.label}
          <IconExternalLink className="size-4.5" />
        </a>
      ) : link ? (
        <Link to={link.href} prefetch="intent" className={buttonClass("outline")}>
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}

export interface WholeWeekProps {
  readonly week: LiveWeek;
  readonly words: WeekWords;
  /** How many sessions to show, where the rest is a click away. */
  readonly most?: number;
}

/** The whole of it, or the beginning of it on another page. */
export function WholeWeek({ week, words: w, most }: WholeWeekProps) {
  const [on, ...others] = week.live;
  const going = week.sessions.find((session) => session.isOn);
  const coming = week.sessions.filter((session) => session !== going).slice(0, most);
  const [next, ...later] = coming;
  const isNewsFirst = !on && week.news.length > 0;
  // What's painted isn't said again under it.
  const rows = !on && !isNewsFirst ? later : coming;
  return (
    <div className="grid gap-10 lg:gap-14">
      {on ? (
        <Painted sign={on.text} small={going ? going.time : null}>
          {going ? <What session={going} words={w} isBig /> : <p className="text-2xl font-bold leading-snug sm:text-3xl">{on.page.title}</p>}
          <Join join={joinOf(on, week)} />
        </Painted>
      ) : null}
      {week.news.length > 0 ? (
        <div className="grid gap-4">
          {week.news.map((news, index) => (
            <News key={news.id} news={news} isPainted={isNewsFirst && index === 0} />
          ))}
        </div>
      ) : null}
      {week.starts.map((starts) => (
        <p key={starts} className="-mb-3 text-lg font-semibold lg:-mb-6">
          {starts}
        </p>
      ))}
      {!on && !isNewsFirst && next ? (
        <Painted
          sign={
            <>
              {next.isFar ? next.date : next.day}
              <br />
              <time dateTime={next.at}>{next.time}</time>
            </>
          }
          says={`${next.isFar ? next.date : next.day} ${next.time}`}
          small={next.isFar ? next.day : next.date}
        >
          <What session={next} words={w} isBig />
          <Join join={joinOf(undefined, week)} />
        </Painted>
      ) : null}
      {others.map((entry, index) => (
        <Painted key={index} sign={entry.text}>
          <p className="text-2xl font-bold leading-snug sm:text-3xl">{entry.page.title}</p>
          <Join join={entry.join} />
        </Painted>
      ))}
      {rows.length > 0 ? <SessionRows sessions={rows} words={w} /> : null}
      {(most ? [] : week.breaks).map((entry, index) => (
        <section key={index} aria-label={w["channels.live.usual"]}>
          <h2 className="display-md">{entry.page?.title ?? w["channels.live.usual"]}</h2>
          <p className="mb-7 mt-3 max-w-2xl text-lg leading-relaxed text-muted-foreground">{entry.since}</p>
          <SessionRows sessions={entry.sessions} words={w} />
        </section>
      ))}
      {!most && (week.sessions.length > 0 || week.breaks.length > 0) ? <p className="-mt-4 text-muted-foreground lg:-mt-6">{week.zone}</p> : null}
    </div>
  );
}

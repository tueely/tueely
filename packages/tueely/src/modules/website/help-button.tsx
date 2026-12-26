// The button in the corner of every page: the questions people ask, with
// their answers, and a message to the business for the rest. What's behind
// it is only fetched once someone opens it: see help-panel.tsx.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import type { ContactView, HoursView } from "../../core/index.js";
import { buttonClass, IconButton, IconClose, IconMessageHelp, OpenStatus, usePageFrame } from "../../ui/index.js";

/** Words the frame gives it. */
export const HELP_WORDS = [
  "website.help",
  "website.help.title",
  "website.help.close",
  "website.help.read",
  "website.help.search",
  "website.help.none",
  "website.help.all",
  "website.help.back",
  "website.help.stuck",
  "website.help.write",
  "website.help.call",
  "website.help.name",
  "website.help.reach",
  "website.help.message",
  "website.help.about",
  "website.help.aboutNot",
  "website.help.send",
  "website.help.sending",
  "website.help.sent",
  "website.help.failed",
] as const;
export type HelpWords = Readonly<Record<(typeof HELP_WORDS)[number], string>>;

export interface HelpFrame {
  /** Gives the questions, and takes a message. */
  readonly href: string;
  /** The page with every question. null without any. */
  readonly questions: string | null;
  /** The page to write to the business on. null when it takes no messages. */
  readonly contact: string | null;
  /** The owner's own line, such as how soon they answer. */
  readonly note: string;
  readonly words: HelpWords;
}

const Panel = lazy(() => import("./help-panel.js"));
const PANEL = "help";

/** Whether to step aside: while someone goes down the page, where it would lie over a button now and then. It's back as soon as they look up, or reach the end. */
function useOutOfTheWay(): boolean {
  const [isAway, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const scrolled = () => {
      const now = window.scrollY;
      if (Math.abs(now - last) < 12) return;
      const isAtEnd = now + window.innerHeight > document.documentElement.scrollHeight - 160;
      setAway(now > last && now > 120 && !isAtEnd);
      last = now;
    };
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => window.removeEventListener("scroll", scrolled);
  }, []);
  return isAway;
}

export interface HelpButtonProps {
  readonly help: HelpFrame;
  readonly phone: ContactView["phone"];
  readonly status: HoursView["status"] | null;
}

export function HelpButton({ help, phone, status }: HelpButtonProps) {
  const { questions, contact, note, words: w } = help;
  const { key, pathname } = useLocation();
  const panel = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  const [isWanted, setWanted] = useState(false);
  const isAway = useOutOfTheWay() && !isOpen;
  const isSmall = usePageFrame().help === "small";
  const opened = (now: boolean) => {
    setOpen(now);
    if (now) setWanted(true);
  };
  // It can be opened before the page's script has loaded.
  useEffect(() => opened(panel.current?.matches(":popover-open") ?? false), []);
  // A link in an answer leads to another page, which is what they wanted to see.
  useEffect(() => {
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
  }, [key]);

  // The page with the form on it has no need of another.
  if (pathname === contact) return null;
  const Icon = isOpen ? IconClose : IconMessageHelp;
  return (
    <>
      <button
        type="button"
        popoverTarget={PANEL}
        className={
          "type-label fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom)+var(--player-height,0px)+var(--strip-height,0px))] z-30 inline-flex h-13 min-w-13 cursor-pointer items-center justify-center gap-2.5 " +
          "rounded-control bg-ink px-3.5 text-[0.9375rem] text-ink-foreground shadow-lg shadow-ink/25 ring-1 ring-ink-foreground/30 transition-[background-color,opacity,translate] duration-200 hover:bg-ink/88 motion-reduce:transition-none sm:bottom-[calc(1.5rem+var(--player-height,0px))] print:hidden " +
          (isSmall ? "sm:right-2 " : "sm:right-6 sm:pl-4 sm:pr-5 ") +
          (isAway ? "translate-y-4 opacity-0 not-focus-visible:pointer-events-none focus-visible:translate-y-0 focus-visible:opacity-100" : "")
        }
      >
        <Icon className="size-5.5" />
        <span className={isSmall ? "sr-only" : "max-sm:sr-only"}>{w["website.help"]}</span>
      </button>
      <div
        ref={panel}
        id={PANEL}
        popover="auto"
        role="dialog"
        aria-labelledby={`${PANEL}-title`}
        onToggle={(event) => event.target === panel.current && opened(event.newState === "open")}
        className={
          "tueely-corner fixed inset-auto bottom-0 right-0 m-0 max-h-[min(44rem,90dvh)] w-full flex-col overflow-hidden border-0 bg-background p-0 text-foreground shadow-2xl max-sm:rounded-t-[min(var(--radius-card),1.25rem)] max-sm:backdrop:bg-ink/55 " +
          "sm:bottom-[calc(5.75rem+var(--player-height,0px))] sm:right-6 sm:max-h-[min(42rem,calc(100dvh-7.5rem-var(--player-height,0px)))] sm:w-[25rem] sm:rounded-[min(var(--radius-card),1.25rem)] sm:border sm:border-border [&:popover-open]:flex"
        }
      >
        <div className="tone-ink flex items-start justify-between gap-4 py-4 pl-5 pr-2.5 sm:pl-6">
          <div className="min-w-0 pt-1.5">
            <p id={`${PANEL}-title`} className="display-sm">
              {w["website.help.title"]}
            </p>
            {status ? <OpenStatus status={status} className="mt-2.5" /> : null}
            {note ? <p className="mt-1.5 text-sm leading-snug text-muted-foreground">{note}</p> : null}
          </div>
          <IconButton aria-label={w["website.help.close"]} popoverTarget={PANEL} popoverTargetAction="hide">
            <IconClose />
          </IconButton>
        </div>
        {isWanted ? (
          <Suspense fallback={<div aria-busy="true" className="h-80" />}>
            <Panel help={help} phone={phone} isOpen={isOpen} />
          </Suspense>
        ) : (
          // Until the page's script is there, and for whoever has none.
          <div className="grid gap-2.5 p-5 sm:p-6">
            {questions ? (
              <Link to={questions} className={buttonClass("secondary", "lg")}>
                {w["website.help.read"]}
              </Link>
            ) : null}
            {contact ? (
              <Link to={contact} className={buttonClass("primary", "lg")}>
                {w["website.help.write"]}
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}

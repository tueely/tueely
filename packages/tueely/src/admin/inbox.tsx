// Something someone sent in that staff answer: a booking, a message, an
// application. Who it's from and how to reach them, what they wrote, the
// buttons that move it on, and a note only staff see.
//
// The page's action gets { id, from, to } from the buttons, so two people
// answering at once can't undo each other, and { intent: "note", id, note }.
import { useState, type ComponentProps, type ReactNode } from "react";
import { useFetcher } from "react-router";
import { Badge, Button, IconMail, IconPhone, Notice, TextArea, type BadgeProps, type ButtonTone } from "../ui/index.js";

interface Reach {
  readonly text: string;
  readonly href: string;
}

export interface InboxEntry {
  readonly id: string;
  /** Sent back with a button, to check nobody changed it first. */
  readonly status: string;
  readonly statusLabel: string;
  readonly tone?: BadgeProps["tone"];
  readonly name: string;
  /** Under the name: "4 people", "For Saturday, March 14". */
  readonly details: readonly string[];
  readonly phone: Reach | null;
  readonly email: Reach | null;
  readonly text: string | null;
  /** "Sent Dec 21, 4:10 p.m." */
  readonly received: string;
  readonly staffNote: string;
  readonly next: readonly { readonly status: string; readonly label: string; readonly tone?: ButtonTone }[];
}

export interface InboxWords {
  readonly call: string;
  readonly email: string;
  readonly note: string;
  readonly noteHint: string;
  readonly saveNote: string;
}

export interface InboxRowProps {
  readonly entry: InboxEntry;
  readonly words: InboxWords;
  /** On the left, big: a booking's time. */
  readonly lead?: ReactNode;
  /** More about it, under what they wrote. */
  readonly children?: ReactNode;
  /** Quiet links at the end of the last line, beside "Staff note". InboxLink draws one. */
  readonly links?: ReactNode;
}

const QUIET = "tap-box cursor-pointer font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

/** A quiet button for an InboxRow's `links`. */
export function InboxLink(props: Omit<ComponentProps<"button">, "className">) {
  return <button type="button" {...props} className={QUIET} />;
}

export function InboxRow({ entry, words, lead, children, links }: InboxRowProps) {
  const fetcher = useFetcher<{ readonly ok: boolean; readonly message?: string }>();
  const [noting, setNoting] = useState(false);
  const busy = fetcher.state !== "idle";
  const reach = "tap-box inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline";
  return (
    <li className={`grid gap-x-6 gap-y-4 border-b border-border px-5 py-5 last:border-0 sm:px-6 ${lead ? "md:grid-cols-[6.5rem_minmax(0,1fr)_auto]" : "md:grid-cols-[minmax(0,1fr)_auto]"}`}>
      {lead ? <div className="type-number whitespace-nowrap text-[1.375rem] leading-tight">{lead}</div> : null}
      <div className="grid min-w-0 content-start gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-[1.0625rem] font-bold leading-snug">{entry.name}</p>
          <Badge tone={entry.tone ?? "neutral"}>{entry.statusLabel}</Badge>
        </div>
        {entry.details.length > 0 ? (
          <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-[0.9375rem]">
            {entry.details.map((detail) => (
              <span key={detail}>{detail}</span>
            ))}
          </p>
        ) : null}
        {entry.text ? <p className="max-w-2xl whitespace-pre-line border-l-4 border-primary pl-3.5 text-[0.9375rem] leading-relaxed">{entry.text}</p> : null}
        {children}
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm pointer-coarse:gap-y-3.5">
          {entry.phone ? (
            <a href={entry.phone.href} aria-label={`${words.call} ${entry.phone.text}`} className={reach}>
              <IconPhone className="size-4 text-muted-foreground" />
              {entry.phone.text}
            </a>
          ) : null}
          {entry.email ? (
            <a href={entry.email.href} aria-label={`${words.email} ${entry.email.text}`} className={`${reach} min-w-0 break-all`}>
              <IconMail className="size-4 shrink-0 text-muted-foreground" />
              {entry.email.text}
            </a>
          ) : null}
          <span className="text-muted-foreground max-sm:basis-full">{entry.received}</span>
          {!noting && !entry.staffNote ? (
            <InboxLink onClick={() => setNoting(true)}>{words.note}</InboxLink>
          ) : null}
          {links}
        </p>
        {fetcher.data && !fetcher.data.ok ? <Notice tone="danger">{fetcher.data.message}</Notice> : null}
        {noting || entry.staffNote ? (
          <fetcher.Form method="post" className="grid max-w-2xl gap-2" onSubmit={() => setNoting(false)}>
            <input type="hidden" name="id" value={entry.id} />
            <input type="hidden" name="intent" value="note" />
            <label className="text-[0.8125rem] font-semibold" htmlFor={`note-${entry.id}`}>
              {words.note} <span className="font-normal text-muted-foreground">{words.noteHint}</span>
            </label>
            <TextArea key={entry.staffNote} id={`note-${entry.id}`} name="note" rows={2} maxLength={500} defaultValue={entry.staffNote} autoFocus={noting} />
            <Button size="sm" tone="secondary" className="justify-self-start" disabled={busy}>
              {words.saveNote}
            </Button>
          </fetcher.Form>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start gap-2 md:justify-end">
        {entry.next.map((next) => (
          <fetcher.Form key={next.status} method="post" className="contents">
            <input type="hidden" name="id" value={entry.id} />
            <input type="hidden" name="from" value={entry.status} />
            <input type="hidden" name="to" value={next.status} />
            <Button size="sm" tone={next.tone ?? "secondary"} disabled={busy}>
              {next.label}
            </Button>
          </fetcher.Form>
        ))}
      </div>
    </li>
  );
}

// Where posts come from: connecting Telegram and YouTube, the channels that
// were found and wait for a yes, and what's connected to one page.
import { useEffect, useState, type ReactNode } from "react";
import { Form, useFetcher, useRevalidator } from "react-router";
import { ActionButton, AdminSection, fillWords } from "../../admin/index.js";
import { Badge, Button, buttonClass, Checkbox, Field, IconExternalLink, IconPlus, IconSend, IconYouTube, Input, Select, Switch } from "../../ui/index.js";
import { TAKES } from "./kinds.js";

type Words = Readonly<Record<string, string>>;

export interface TelegramView {
  /** Whether the site has a bot's token. */
  readonly hasToken: boolean;
  /** "@example_bot", once it's connected. */
  readonly bot: string | null;
  readonly add: { readonly channel: string; readonly group: string } | null;
  /** Chats the bot is in that aren't on the site. */
  readonly found: readonly { readonly id: string; readonly title: string; readonly kind: string }[];
}

/** How often the page looks whether a channel was added, and for how long after someone went to add one. */
const LOOKS_EVERY = 3000;
const LOOKS_FOR = 10 * 60_000;

/** Fetches the page again every few seconds after something was opened on Telegram, until there's more on it than before. */
function useWaiting(count: number): readonly [boolean, () => void] {
  const { revalidate } = useRevalidator();
  const [since, setSince] = useState<{ readonly count: number } | null>(null);
  const isWaiting = since !== null && count <= since.count;
  useEffect(() => {
    if (!isWaiting) return;
    const timer = window.setInterval(() => document.visibilityState === "visible" && void revalidate(), LOOKS_EVERY);
    const end = window.setTimeout(() => setSince(null), LOOKS_FOR);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(end);
    };
  }, [isWaiting, revalidate]);
  return [isWaiting, () => setSince({ count })];
}

/** What the choice of a page says when a chat gets a new one that's for quotes. */
export const FOR_QUOTES = "quotes";

export interface TelegramCardProps {
  readonly telegram: TelegramView;
  /** The pages a found chat can go on, for the list of all of them. On one page's own admin page, it goes there. */
  readonly pages?: readonly { readonly id: string; readonly title: string }[];
  readonly words: Words;
}

export function TelegramCard({ telegram, pages, words: w }: TelegramCardProps) {
  const { hasToken, bot, add, found } = telegram;
  const [isWaiting, wait] = useWaiting(found.length);
  return (
    <AdminSection title={w["channels.telegram.title"]!} description={w["channels.telegram.about"]}>
      <div className="grid gap-5">
        {found.length > 0 ? (
          <div className="grid gap-3">
            <p className="text-sm font-semibold">{w["channels.telegram.found"]}</p>
            <ul className="grid gap-3">
              {found.map((chat) => (
                <li key={chat.id} className="grid gap-4 rounded-[min(var(--radius-card),0.75rem)] border-2 border-primary bg-primary-soft/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-bold leading-snug" dir="auto">
                      {chat.title}
                    </p>
                    <Badge>{w[`channels.telegram.found.${chat.kind}`]}</Badge>
                  </div>
                  <Form method="post" className="flex flex-wrap items-end gap-2.5">
                    <input type="hidden" name="intent" value="put" />
                    <input type="hidden" name="id" value={chat.id} />
                    {pages ? (
                      <Field label={w["channels.telegram.putWhere"]!} className="min-w-44 flex-1">
                        {(ids) => (
                          <Select {...ids} name="page" defaultValue="">
                            <option value="">{w["channels.telegram.putNew"]}</option>
                            <option value={FOR_QUOTES}>{w["channels.telegram.putQuotes"]}</option>
                            {pages.map((page) => (
                              <option key={page.id} value={page.id}>
                                {page.title}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                    ) : null}
                    <Button type="submit">{w["channels.telegram.put"]}</Button>
                  </Form>
                  <div className="-mb-1.5 -ml-3">
                    <ActionButton tone="ghost" size="sm" fields={{ intent: "leave", id: chat.id }} confirm={fillWords(w["channels.telegram.leaveConfirm"]!, { name: chat.title })}>
                      {w["channels.telegram.leave"]}
                    </ActionButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!hasToken ? (
          <p className="text-sm leading-relaxed text-muted-foreground">{w["channels.telegram.off"]}</p>
        ) : !add || !bot ? (
          <div>
            <ActionButton tone="primary" fields={{ intent: "connect" }}>
              <IconSend className="size-4.5" />
              {w["channels.telegram.connect"]}
            </ActionButton>
          </div>
        ) : (
          <>
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-2.5">
                {(["channel", "group"] as const).map((kind) => (
                  <a key={kind} href={add[kind]} target="_blank" rel="noopener noreferrer" onClick={wait} className={buttonClass(kind === "channel" && found.length === 0 ? "primary" : "secondary", "md")}>
                    <IconPlus className="size-4.5" />
                    {w[kind === "channel" ? "channels.telegram.addChannel" : "channels.telegram.addGroup"]}
                  </a>
                ))}
              </div>
              <p role="status" className="text-sm leading-relaxed text-muted-foreground">
                {isWaiting ? `${w["channels.telegram.waiting"]}…` : fillWords(w["channels.telegram.adding"]!, { bot })}
              </p>
            </div>
            <div className="grid justify-items-start gap-2 border-t border-border pt-4">
              <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{w["channels.telegram.limit"]}</p>
              <ActionButton tone="ghost" size="sm" className="-ml-3" fields={{ intent: "connect" }}>
                {w["channels.telegram.check"]}
              </ActionButton>
            </div>
          </>
        )}
      </div>
    </AdminSection>
  );
}

export function YouTubeCard({ error, words: w }: { readonly error?: string | undefined; readonly words: Words }) {
  return (
    <AdminSection title={w["channels.youtube.title"]!} description={w["channels.youtube.about"]}>
      <Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="youtube" />
        <Field label={w["channels.youtube.address"]!} {...(error ? { error } : {})}>
          {(ids) => <Input {...ids} name="address" required inputMode="url" placeholder="https://www.youtube.com/@" maxLength={300} />}
        </Field>
        <div>
          <Button type="submit" tone="secondary">
            <IconYouTube className="size-4.5" />
            {w["channels.admin.add"]}
          </Button>
        </div>
      </Form>
    </AdminSection>
  );
}

export interface SourceView {
  readonly id: string;
  readonly service: "telegram" | "youtube";
  readonly title: string;
  readonly kind: string;
  readonly showsAtOnce: boolean;
  readonly takes: readonly string[];
  readonly isThere: boolean;
  /** Its place here was made before the site was let in on Telegram. */
  readonly isNew: boolean;
  /** "The last post came in on March 3, 2026" */
  readonly last: string;
  /** "Live now", or when the next one is. */
  readonly live: string | null;
  /** Private, and nobody has said how people join it. */
  readonly isLost: boolean;
}

export interface SourcesCardProps {
  readonly sources: readonly SourceView[];
  readonly bot: string | null;
  /** Opens the bot, to forward older posts to it. */
  readonly forward: string | null;
  /** On a page for quotes, where not everything that comes in is one. */
  readonly isForQuotes?: boolean;
  readonly words: Words;
}

/** What brings posts to one page, and what each may bring. */
export function SourcesCard({ sources, bot, forward, isForQuotes = false, words: w }: SourcesCardProps) {
  const shown = sources.filter((source) => source.kind !== "person");
  return (
    <AdminSection title={w["channels.source.title"]!}>
      <div className="grid gap-5">
        {shown.map((source) => (
          <Source key={source.id} source={source} isForQuotes={isForQuotes} words={w} />
        ))}
        {forward && bot && shown.some((source) => source.service === "telegram") ? (
          <details className="group rounded-[min(var(--radius-card),0.75rem)] bg-muted px-4">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              {w["channels.source.older"]}
              <IconPlus className="size-4.5 transition-transform group-open:rotate-45" />
            </summary>
            <div className="grid gap-3 pb-5 text-[0.9375rem] leading-relaxed">
              <p>{w["channels.source.olderAbout"]}</p>
              <ol className="grid list-decimal gap-2.5 pl-5 marker:font-semibold">
                <li>
                  <a href={forward} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-link underline underline-offset-4">
                    {fillWords(w["channels.source.older1"]!, { bot })}
                    <IconExternalLink className="size-4" />
                  </a>{" "}
                  {w["channels.source.older1After"]}
                </li>
                <li>{w["channels.source.older2"]}</li>
              </ol>
            </div>
          </details>
        ) : null}
      </div>
    </AdminSection>
  );
}

function Source({ source, isForQuotes, words: w }: { readonly source: SourceView; readonly isForQuotes: boolean; readonly words: Words }) {
  const Icon = source.service === "youtube" ? IconYouTube : IconSend;
  const isTelegram = source.service === "telegram";
  return (
    <div className="grid gap-4 rounded-[min(var(--radius-card),0.75rem)] border border-border p-4">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <p className="font-bold leading-snug" dir="auto">
            {source.title}
          </p>
          <p className={`mt-0.5 text-sm leading-snug ${source.isThere || source.isNew ? "text-muted-foreground" : "font-semibold text-danger"}`}>
            {source.isThere ? source.last : w[source.isNew ? "channels.source.notYet" : isTelegram ? "channels.source.gone" : "channels.source.goneYoutube"]}
          </p>
        </div>
      </div>
      {source.live ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-primary-soft px-3.5 py-2 text-sm">
          <span className="font-semibold">{source.live}</span>
          <ActionButton tone="ghost" size="sm" fields={{ intent: "over", id: source.id }}>
            {w["channels.source.liveClear"]}
          </ActionButton>
        </div>
      ) : null}
      {source.isLost ? <p className="text-sm leading-snug">{w["channels.source.private"]}</p> : null}
      <SourceChoices source={source} on={isForQuotes && isTelegram ? w["channels.source.showsQuotes"] : undefined} words={w}>
        {isTelegram && source.kind === "group" ? <p className="text-[0.8125rem] leading-snug text-muted-foreground">{w["channels.source.group"]}</p> : null}
      </SourceChoices>
      <div className="-mb-1.5 -ml-3">
        <ActionButton tone="ghost" size="sm" fields={{ intent: "off", id: source.id }} confirm={fillWords(w["channels.source.offConfirm"]!, { name: source.title })}>
          {w["channels.source.off"]}
        </ActionButton>
      </div>
    </div>
  );
}

/** Saved as soon as they're pressed. */
function SourceChoices({ source, on, words: w, children }: { readonly source: SourceView; /** Said while what comes in is shown straight away. */ readonly on: string | undefined; readonly words: Words; readonly children: ReactNode }) {
  const fetcher = useFetcher();
  const sent = fetcher.formData;
  const isOn = sent ? sent.get("shows") === "1" : source.showsAtOnce;
  const takes = sent ? sent.getAll("takes").map(String) : source.takes;
  const save = (next: { readonly shows?: boolean; readonly takes?: readonly string[] }) => {
    const form = new FormData();
    form.set("intent", "source");
    form.set("id", source.id);
    if (next.shows ?? isOn) form.set("shows", "1");
    for (const kind of next.takes ?? takes) form.append("takes", kind);
    void fetcher.submit(form, { method: "post" });
  };
  const hint = isOn ? on : w["channels.source.showsOff"];
  return (
    <div className="grid gap-4">
      <Switch label={w["channels.source.shows"]!} {...(hint ? { hint } : {})} checked={isOn} onChange={(event) => save({ shows: event.target.checked })} />
      {source.service === "telegram" ? (
        <fieldset className="grid gap-2.5">
          <legend className="mb-2.5 text-sm font-semibold">{w["channels.source.takes"]}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2.5">
            {TAKES.map((kind) => (
              <Checkbox key={kind} label={w[`channels.source.takes.${kind}`]!} checked={takes.includes(kind)} onChange={(event) => save({ takes: event.target.checked ? [...takes, kind] : takes.filter((other) => other !== kind) })} />
            ))}
          </div>
          {children}
        </fieldset>
      ) : null}
    </div>
  );
}

// Behind the help button: the questions, one with its answer, and a short
// message to the business, one at a time. It keeps what was typed when it's
// shut, and on the next page.
import { useDeferredValue, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { searchable, type ContactView } from "../../core/index.js";
import { BotTrap, Button, buttonClass, Field, IconButton, IconCheck, IconChevronRight, IconClose, IconPhone, IconSearch, Input, Markdown, Notice, TextArea } from "../../ui/index.js";
import type { HelpFrame } from "./help-button.js";
import type { HelpAnswer, HelpQuestion } from "./help.js";

type View = { readonly at: "list" } | { readonly at: "answer"; readonly question: HelpQuestion } | { readonly at: "write" } | { readonly at: "sent"; readonly text: string };

/** How many show before someone looks for more. More than that is a list to read, not a hand. */
const FIRST = 6;
const LIST: View = { at: "list" };
const EMPTY = { name: "", reach: "", message: "" };

export interface HelpPanelProps {
  readonly help: HelpFrame;
  readonly phone: ContactView["phone"];
  readonly isOpen: boolean;
}

export default function HelpPanel({ help, phone, isOpen }: HelpPanelProps) {
  const { words: w, contact } = help;
  const [questions, setQuestions] = useState<readonly HelpQuestion[] | null>(help.questions ? null : []);
  const [view, setView] = useState<View>(help.questions ? LIST : { at: "write" });
  const [about, setAbout] = useState("");
  const [draft, setDraft] = useState(EMPTY);
  const [problem, setProblem] = useState<Extract<HelpAnswer, { readonly ok: false }> | null>(null);
  const [isSending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!help.questions) return;
    fetch(help.href, { headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? (response.json() as Promise<{ questions: readonly HelpQuestion[] }>) : Promise.reject(new Error(String(response.status)))))
      .then((data) => setQuestions(data.questions))
      // Without them, there's still someone to write to.
      .catch(() => (setQuestions([]), contact ? setView({ at: "write" }) : undefined));
  }, [help.href, help.questions, contact]);

  // Whoever can't see it change is taken to what's new.
  useEffect(() => {
    if (!isOpen) return;
    box.current?.scrollTo(0, 0);
    box.current?.focus({ preventScroll: true });
  }, [view, isOpen]);

  const write = (subject: string) => {
    setAbout(subject);
    setProblem(null);
    setView({ at: "write" });
  };
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    setSending(true);
    setProblem(null);
    try {
      const response = await fetch(help.href, { method: "POST", body });
      const answer = (await response.json()) as HelpAnswer;
      if (answer.ok) {
        setDraft((typed) => ({ ...typed, message: "" }));
        setView({ at: "sent", text: answer.message });
      } else setProblem(answer);
    } catch {
      setProblem({ ok: false, message: w["website.help.failed"], field: null });
    } finally {
      setSending(false);
    }
  };
  const typed = (name: keyof typeof EMPTY) => ({
    name,
    value: draft[name],
    onChange: (event: { readonly target: { readonly value: string } }) => setDraft((now) => ({ ...now, [name]: event.target.value })),
  });
  const errorFor = (name: string) => (problem?.field === name ? { error: problem.message } : {});
  const back = questions && questions.length > 0 ? <Back onClick={() => setView(LIST)}>{w["website.help.back"]}</Back> : null;

  /** The ways to reach someone, under the questions. */
  const reach = (subject: string, title?: string) =>
    contact || phone ? (
      <div className="border-t border-border px-5 py-4 sm:px-6">
        {title ? <p className="mb-2.5 text-sm font-semibold">{title}</p> : null}
        <div className="flex gap-2.5">
          {contact ? (
            <Button type="button" className="flex-1" onClick={() => write(subject)}>
              {w["website.help.write"]}
            </Button>
          ) : null}
          {phone ? (
            <a href={phone.href} aria-label={`${w["website.help.call"]}, ${phone.text}`} className={`${buttonClass(contact ? "secondary" : "primary")} ${contact ? "" : "flex-1"}`}>
              <IconPhone className="size-4" />
              {w["website.help.call"]}
            </a>
          ) : null}
        </div>
      </div>
    ) : null;

  const scroller = (children: ReactNode, className = "") => (
    <div ref={box} tabIndex={-1} className={`min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 outline-none sm:px-6 ${className}`}>
      {children}
    </div>
  );

  if (view.at === "answer") {
    const { question, answer } = view.question;
    return (
      <>
        {scroller(
          <>
            {back}
            <h2 className="mt-3 text-xl font-bold leading-snug">{question}</h2>
            <Markdown text={answer} className="mt-3 text-[0.9375rem]" />
          </>,
          "pb-7 pt-4",
        )}
        {reach(question, w["website.help.stuck"])}
      </>
    );
  }
  if (view.at === "sent") {
    return scroller(
      <div role="status">
        <span className="grid size-12 place-items-center rounded-full bg-success text-success-foreground">
          <IconCheck className="size-6" />
        </span>
        <p className="display-sm mt-5">{w["website.help.sent"]}</p>
        <p className="mb-6 mt-2.5 leading-relaxed">{view.text}</p>
        {back}
      </div>,
      "py-8",
    );
  }
  if (view.at === "write") {
    return (
      <form onSubmit={(event) => void send(event)} className="relative flex min-h-0 flex-auto flex-col">
        {scroller(
          <>
            {back}
            <BotTrap />
            <input type="hidden" name="about" value={about} />
            {about ? (
              <p className="mt-3 flex items-center justify-between gap-2 rounded-[min(var(--radius-control),0.75rem)] bg-muted py-1 pl-3.5 pr-1 text-sm">
                <span className="min-w-0 truncate">{w["website.help.about"].replace("{question}", about)}</span>
                <IconButton aria-label={w["website.help.aboutNot"]} onClick={() => setAbout("")} className="min-h-9!">
                  <IconClose className="size-4" />
                </IconButton>
              </p>
            ) : null}
            {problem && !problem.field ? (
              <Notice tone="danger" className="mt-4">
                {problem.message}
              </Notice>
            ) : null}
            <div className={`grid gap-4 ${back ? "mt-4" : ""}`}>
              <Field label={w["website.help.name"]} {...errorFor("name")}>
                {(ids) => <Input {...ids} {...typed("name")} autoComplete="name" maxLength={80} required />}
              </Field>
              <Field label={w["website.help.reach"]} {...errorFor("reach")}>
                {(ids) => <Input {...ids} {...typed("reach")} autoComplete="email" maxLength={120} required />}
              </Field>
              <Field label={w["website.help.message"]} {...errorFor("message")}>
                {(ids) => <TextArea {...ids} {...typed("message")} rows={5} maxLength={1800} required />}
              </Field>
            </div>
          </>,
          `pb-6 ${back ? "pt-4" : "pt-6"}`,
        )}
        <div className="border-t border-border px-5 py-4 sm:px-6">
          <Button type="submit" className="w-full" disabled={isSending}>
            {w[isSending ? "website.help.sending" : "website.help.send"]}
          </Button>
        </div>
      </form>
    );
  }
  return (
    <>
      {scroller(questions === null ? <div aria-busy="true" className="h-72" /> : <List questions={questions} onPick={(question) => setView({ at: "answer", question })} words={w} />, "pb-3 pt-2")}
      {reach("")}
    </>
  );
}

function Back({ onClick, children }: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="tap-box -ml-1 inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
      <IconChevronRight className="size-4 rotate-180" />
      {children}
    </button>
  );
}

function List({ questions, onPick, words: w }: { readonly questions: readonly HelpQuestion[]; readonly onPick: (question: HelpQuestion) => void; readonly words: HelpFrame["words"] }) {
  const [text, setText] = useState("");
  const [showsAll, setShowsAll] = useState(false);
  const wanted = searchable(useDeferredValue(text)).split(/\s+/).filter(Boolean);
  const found = wanted.length > 0 ? questions.filter((entry) => wanted.every((word) => searchable(`${entry.question} ${entry.topic} ${entry.answer}`).includes(word))) : questions;
  // One that's about it in its question comes before one that mentions it.
  const shown = wanted.length > 0 ? [...found].sort((a, b) => Number(wanted.every((word) => searchable(b.question).includes(word))) - Number(wanted.every((word) => searchable(a.question).includes(word)))) : showsAll ? found : found.slice(0, FIRST);
  return (
    <>
      {questions.length > FIRST ? (
        <div className="relative mb-1 mt-3">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={text} onChange={(event) => setText(event.target.value)} aria-label={w["website.help.search"]} placeholder={w["website.help.search"]} className="pl-10.5!" />
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p role="status" className="py-6 leading-relaxed">
          {w["website.help.none"]}
        </p>
      ) : (
        <ul>
          {shown.map((entry) => (
            <li key={entry.id} className="border-b border-border last:border-0">
              <button type="button" onClick={() => onPick(entry)} className="group flex w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left font-medium leading-snug">
                <span className="underline-offset-4 group-hover:underline">{entry.question}</span>
                <IconChevronRight className="size-4.5 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {wanted.length === 0 && !showsAll && found.length > FIRST ? (
        <button type="button" onClick={() => setShowsAll(true)} className="tap-box mb-3 mt-1 cursor-pointer text-sm font-semibold underline underline-offset-4">
          {w["website.help.all"].replace("{count}", String(found.length))}
        </button>
      ) : null}
    </>
  );
}

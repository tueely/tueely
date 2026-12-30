// A form on the site: its questions in parts, what's wrong with an answer
// beside it, and thanks once it's sent. On its own page a form with headings
// has them on the left and the questions on the right; inside another page
// it's one column. What someone typed is kept in their browser until they
// send it, all but private questions, so a long form survives a phone call.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFetcher } from "react-router";
import { AttachmentInput, BotTrap, Button, buttonClass, Choice, ChoiceCard, Field, Input, Markdown, Notice, Select, TextArea, useAnswer } from "../../ui/index.js";
import type { FormResult, FormViewData, FormWords, VisibleQuestion } from "./page.js";
import { formParts } from "./questions.js";

export interface FormViewProps {
  readonly form: FormViewData;
  /** What came back when it was sent without the page's script. From useActionData, on the form's own page. */
  readonly result?: FormResult | undefined;
  /** Its headings beside the questions, for a page of its own. */
  readonly wide?: boolean;
  /** Beside the button on a wide form, under it otherwise: who to call when they're stuck. */
  readonly aside?: ReactNode;
  /** Only to look at, while it's being written: nothing's kept or sent. */
  readonly isPreview?: boolean;
}

export function FormView(props: FormViewProps) {
  // Another go is a new form: nothing of the last one stays.
  const [round, setRound] = useState(0);
  return <Round key={round} {...props} result={round === 0 ? props.result : undefined} onAgain={() => setRound(round + 1)} />;
}

function Round({ form, result: given, wide = false, aside, isPreview = false, onAgain }: FormViewProps & { readonly onAgain: () => void }) {
  const fetcher = useFetcher<FormResult>();
  const result = fetcher.data ?? given;
  const { words: w } = form;
  const answer = useAnswer(result);
  const box = useRef<HTMLFormElement>(null);
  const kept = useKept(box, form, result?.ok === true, isPreview);
  const setBox = useCallback(
    (element: HTMLFormElement | null) => {
      box.current = element;
      answer(element);
    },
    [answer],
  );

  if (result?.ok) {
    return (
      <section ref={answer} tabIndex={-1} className="tone-brand rounded-card p-7 outline-none sm:p-12">
        <h2 className="display-lg">{result.title}</h2>
        <Markdown text={result.text} className="mt-4 max-w-xl text-lg! sm:text-xl!" />
        <button type="button" onClick={onAgain} className={`${buttonClass("outline")} mt-8`}>
          {w["forms.fill.again"]}
        </button>
      </section>
    );
  }
  if (!form.isOpen) return <Markdown text={form.closedText} className="max-w-xl rounded-card bg-muted p-6 sm:p-8" />;

  const parts = formParts(form.questions);
  const beside = wide && parts.some((part) => part.heading);
  const problems = result?.problems ?? {};
  const sending = fetcher.state !== "idle";
  const button = (
    <div className="grid justify-items-start gap-3">
      <Button type="submit" size="lg" disabled={sending}>
        {sending ? w["forms.fill.sending"] : form.button}
      </Button>
      {kept.isOn ? <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{w["forms.fill.kept"]}</p> : null}
    </div>
  );
  const row = beside ? "grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:gap-x-24" : "grid gap-6";

  return (
    <fetcher.Form ref={setBox} method="post" action={form.href} className="relative grid gap-8" {...(form.questions.some((question) => question.kind === "file") ? { encType: "multipart/form-data" as const } : {})}>
      <BotTrap />
      {result ? <Notice tone="danger">{result.message}</Notice> : null}
      {kept.isBack ? (
        <Notice>
          <span className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            {w["forms.fill.restored"]}
            <button type="button" onClick={kept.forget} className="tap-box cursor-pointer font-semibold underline underline-offset-4">
              {w["forms.fill.restart"]}
            </button>
          </span>
        </Notice>
      ) : null}
      {parts.map((part, index) => (
        <div
          key={part.heading?.id ?? "first"}
          {...(part.heading ? { role: "group", "aria-labelledby": `part-${part.heading.id}` } : {})}
          className={`min-w-0 ${row} ${part.heading && (beside || index > 0) ? "border-t-2 border-foreground pt-7" : ""} ${beside ? "pb-6 lg:pb-10" : ""}`}
        >
          {part.heading ? (
            <div>
              <h2 id={`part-${part.heading.id}`} className="display-sm">
                {part.heading.label}
              </h2>
              {part.heading.hint ? <p className="mt-3 max-w-sm leading-relaxed text-muted-foreground">{part.heading.hint}</p> : null}
            </div>
          ) : beside ? (
            <span className="hidden lg:block" />
          ) : null}
          <div className="grid content-start gap-x-5 gap-y-6 sm:grid-cols-2">
            {part.questions.map((question) => (
              <Ask key={question.id} question={question} words={w} error={problems[question.id]} start={question.kind === "service" ? form.about : null} fileHint={form.fileHint} />
            ))}
          </div>
        </div>
      ))}
      {beside ? (
        <div className={`${row} border-t-2 border-foreground pt-7`}>
          <div className="max-lg:order-last">{aside}</div>
          {button}
        </div>
      ) : (
        <>
          {button}
          {aside}
        </>
      )}
    </fetcher.Form>
  );
}

interface AskProps {
  readonly question: VisibleQuestion;
  readonly words: FormWords;
  readonly error: string | undefined;
  readonly start: string | null;
  readonly fileHint: string;
}

/** Few and short enough to lay out as buttons. More go in a list that opens. */
const areShort = (options: readonly string[]) => options.length <= 8 && options.every((option) => option.length <= 26);

/** One question. */
function Ask({ question, words: w, error, start, fileHint }: AskProps) {
  const { kind, isRequired: required } = question;
  const name = `q-${question.id}`;
  const width = question.isHalf ? "" : "sm:col-span-2";
  const label = required ? (
    question.label
  ) : (
    <>
      {question.label} <span className="font-normal text-muted-foreground">{w["forms.fill.optional"]}</span>
    </>
  );
  const field = (hint: string, control: (ids: { id: string }) => ReactNode) => (
    <Field label={label} {...(hint ? { hint } : {})} error={error} className={width}>
      {control}
    </Field>
  );

  if (kind === "agree") {
    return (
      <div className="sm:col-span-2">
        <label className="flex cursor-pointer items-start gap-3.5 rounded-[min(var(--radius-card),1rem)] border border-border bg-card p-4 leading-relaxed transition-colors hover:border-muted-foreground/60 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <input type="checkbox" name={name} value="yes" required={required} {...(error ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {})} className="mt-1 size-5 shrink-0 accent-ink outline-none" />
          <span className="min-w-0">
            {label}
            {question.hint ? <span className="mt-1 block text-[0.9375rem] text-muted-foreground">{question.hint}</span> : null}
            {question.href ? (
              <a href={question.href} target="_blank" rel="noopener" className="mt-1 block w-fit font-semibold underline underline-offset-4">
                {w["forms.fill.read"]}
              </a>
            ) : null}
          </span>
        </label>
        {error ? <Problem id={`${name}-error`}>{error}</Problem> : null}
      </div>
    );
  }

  if (kind === "choice" || kind === "choices" || (kind === "service" && question.choices.length <= 6)) {
    const type = kind === "choices" ? ("checkbox" as const) : ("radio" as const);
    const options = kind === "service" ? question.choices : question.options.map((option) => ({ value: option, label: option, detail: "" }));
    const short = kind !== "service" && areShort(question.options);
    if (type === "checkbox" || short || options.length <= 6) {
      const hint = question.hint || (type === "checkbox" ? w["forms.fill.any"] : "");
      const input = (index: number) => ({
        name,
        type,
        // A browser can only insist on one of several with radio buttons. The server checks the rest.
        required: required && type === "radio",
        ...(index === 0 ? { ...(error ? { "aria-invalid": true } : {}), "aria-describedby": [hint ? `${name}-hint` : "", error ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined } : {}),
      });
      return (
        <fieldset className={`min-w-0 ${short && question.isHalf ? "" : "sm:col-span-2"}`}>
          <legend className="text-sm font-semibold">{label}</legend>
          {hint ? (
            <p id={`${name}-hint`} className="mt-1 text-[0.8125rem] leading-snug text-muted-foreground">
              {hint}
            </p>
          ) : null}
          {short ? (
            <div className={`flex flex-wrap gap-2 ${hint ? "mt-2.5" : "mt-1.5"}`}>
              {options.map((option, index) => (
                <Choice key={option.value} {...input(index)} value={option.value}>
                  {option.label}
                </Choice>
              ))}
            </div>
          ) : (
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {options.map((option, index) => (
                <ChoiceCard key={option.value} {...input(index)} value={option.value} title={option.label} {...(option.detail ? { detail: option.detail } : {})} defaultChecked={option.value === start} />
              ))}
            </div>
          )}
          {error ? <Problem id={`${name}-error`}>{error}</Problem> : null}
        </fieldset>
      );
    }
  }

  const common = { name, required };
  switch (kind) {
    case "choice":
    case "service":
      return field(question.hint, (ids) => (
        <Select {...ids} {...common} defaultValue={start ?? ""}>
          <option value="" disabled={required}>
            {w["forms.fill.pick"]}
          </option>
          {kind === "service"
            ? question.choices.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.detail ? `${option.label}, ${option.detail}` : option.label}
                </option>
              ))
            : question.options.map((option) => <option key={option}>{option}</option>)}
        </Select>
      ));
    case "long":
      return field(question.hint, (ids) => <TextArea {...ids} {...common} rows={5} maxLength={5000} />);
    case "address":
      return field(question.hint, (ids) => <TextArea {...ids} {...common} rows={2} maxLength={300} autoComplete="street-address" />);
    case "file":
      return field(question.hint || fileHint, (ids) => <AttachmentInput {...ids} {...common} />);
    case "name":
      return field(question.hint, (ids) => <Input {...ids} {...common} autoComplete="name" maxLength={100} />);
    case "email":
      return field(question.hint, (ids) => <Input {...ids} {...common} type="email" autoComplete="email" maxLength={160} />);
    case "phone":
      return field(question.hint, (ids) => <Input {...ids} {...common} type="tel" autoComplete="tel" maxLength={40} />);
    case "number":
      return field(question.hint, (ids) => <Input {...ids} {...common} inputMode="decimal" maxLength={20} />);
    case "date":
      return field(question.hint, (ids) => <Input {...ids} {...common} type="date" min="1900-01-01" max="2199-12-31" />);
    default:
      return field(question.hint, (ids) => <Input {...ids} {...common} maxLength={300} />);
  }
}

function Problem({ id, children }: { readonly id: string; readonly children: ReactNode }) {
  return (
    <p id={id} className="mt-2 text-[0.8125rem] font-semibold leading-snug text-danger">
      {children}
    </p>
  );
}

const KEEP_MS = 14 * 86_400_000;
type Typed = Record<string, string[]>;

/** Keeps what's typed in this browser until it's sent, for two weeks at most. Private answers and files are never kept. */
function useKept(box: RefObject<HTMLFormElement | null>, form: FormViewData, isSent: boolean, isOff: boolean) {
  const key = `tueely-form-${form.id}`;
  const [isOn, setOn] = useState(false);
  const [isBack, setBack] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element || isOff) return;
    // With fewer questions there's little to lose.
    if (form.questions.filter((question) => question.kind !== "heading").length < 6) return;
    const skipped = new Set(["website", ...form.questions.filter((question) => question.isPrivate || question.kind === "file").map((question) => `q-${question.id}`)]);
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? "null") as { at: number; typed: Typed } | null;
      if (stored && Date.now() - stored.at < KEEP_MS && fill(element, stored.typed, form.about !== null)) setBack(true);
      setOn(true);
    } catch {
      // No storage, or something else in it: the form works without.
      return;
    }
    let timer = 0;
    const save = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const typed: Typed = {};
        for (const [name, value] of new FormData(element)) if (typeof value === "string" && value && !skipped.has(name)) (typed[name] ??= []).push(value);
        try {
          if (Object.keys(typed).length > 0) localStorage.setItem(key, JSON.stringify({ at: Date.now(), typed }));
          else localStorage.removeItem(key);
        } catch {
          // Full, or switched off since.
        }
      }, 400);
    };
    element.addEventListener("input", save);
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener("input", save);
    };
    // The questions only change with the form.
  }, [box, key, isOff]);

  const drop = useCallback(() => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was kept then.
    }
  }, [key]);
  useEffect(() => {
    if (isSent) drop();
  }, [isSent, drop]);
  return {
    isOn,
    isBack,
    forget: () => {
      box.current?.reset();
      drop();
      setBack(false);
    },
  };
}

/** Puts what was kept back in its fields. Says whether there was any. `isAbout` leaves the service the page came with. */
function fill(form: HTMLFormElement, typed: Typed, isAbout: boolean): boolean {
  let filled = false;
  for (const field of form.elements) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)) continue;
    const values = typed[field.name];
    if (!values || (field instanceof HTMLInputElement && field.type === "file")) continue;
    if (field instanceof HTMLInputElement && (field.type === "radio" || field.type === "checkbox")) {
      if (isAbout && field.type === "radio" && [...form.querySelectorAll<HTMLInputElement>(`[name="${field.name}"]`)].some((other) => other.defaultChecked)) continue;
      field.checked = values.includes(field.value);
    } else if (field instanceof HTMLSelectElement && isAbout && field.value) continue;
    else field.value = values[0] ?? "";
    filled = true;
  }
  return filled;
}

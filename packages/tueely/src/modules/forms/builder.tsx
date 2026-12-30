// Writing a form: its questions in a list, each opening to its settings.
// The page holds them, so its preview follows every change.
import { useId, useState } from "react";
import { DragHandle, fillWords, moved, OpenButton, stay, useAdminWords, useDragRows } from "../../admin/index.js";
import {
  Badge,
  Button,
  Field,
  IconAlignLeft,
  IconArrowDown,
  IconArrowUp,
  IconButton,
  IconCalendarDays,
  IconChevronDown,
  IconCircleDot,
  IconClipboardList,
  IconCopy,
  IconHash,
  IconHeading2,
  IconListChecks,
  IconMail,
  IconMapPin,
  IconPaperclip,
  IconPhone,
  IconPlus,
  IconSquareCheck,
  IconTextCursor,
  IconTrash,
  IconUser,
  Input,
  Select,
  Switch,
  TextArea,
  type IconComponent,
} from "../../ui/index.js";
import type { FORMS_VOCABULARY } from "./index.js";
import { canBeHalf, hasOptions, QUESTION_KINDS, type Question, type QuestionKind } from "./questions.js";

const ICONS: Readonly<Record<QuestionKind, IconComponent>> = {
  name: IconUser,
  email: IconMail,
  phone: IconPhone,
  address: IconMapPin,
  text: IconTextCursor,
  long: IconAlignLeft,
  number: IconHash,
  date: IconCalendarDays,
  choice: IconCircleDot,
  choices: IconListChecks,
  service: IconClipboardList,
  agree: IconSquareCheck,
  file: IconPaperclip,
  heading: IconHeading2,
};

export type BuilderWords = Record<Extract<keyof typeof FORMS_VOCABULARY, `forms.build.${string}` | `forms.kind.${string}`>, string>;

export interface BuilderProps {
  readonly questions: readonly Question[];
  readonly onChange: (questions: Question[]) => void;
  /** Leave out the question about services on a site without any. */
  readonly hasServices: boolean;
  /** The question to open: the one with something wrong. */
  readonly problem: string | null;
  readonly words: BuilderWords;
}

const newId = () => Math.random().toString(36).slice(2, 10).padEnd(4, "0");

export function Builder({ questions, onChange, hasServices, problem, words: w }: BuilderProps) {
  const word = useAdminWords();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(questions.length === 0);
  // A mistake found on saving opens its question, once.
  const [shown, setShown] = useState<string | null>(null);
  if (problem !== shown) {
    setShown(problem);
    if (problem) setOpen(problem);
  }
  const move = (from: number, to: number) => onChange(moved(questions, from, to));
  const drag = useDragRows(move);
  const change = (id: string, next: Partial<Question>) => onChange(questions.map((question) => (question.id === id ? { ...question, ...next } : question)));
  const add = (kind: QuestionKind) => {
    const id = newId();
    const label = kind === "name" || kind === "email" || kind === "phone" || kind === "address" ? w[`forms.kind.${kind}`] : "";
    onChange([...questions, { id, kind, label, hint: "", isRequired: kind === "name" || kind === "email" || kind === "agree", isHalf: false, isPrivate: false, options: [], href: "" }]);
    setOpen(id);
    setAdding(false);
  };
  const kinds = QUESTION_KINDS.filter((kind) => kind !== "service" || hasServices);

  return (
    <div>
      <ol>
        {questions.map((question, index) => {
          const Icon = ICONS[question.kind];
          const name = question.label || w["forms.build.untitled"];
          const isOpen = open === question.id;
          return (
            <li key={question.id} {...drag.row(index)} className={`border-b border-border ${question.kind === "heading" ? "bg-muted/60" : ""} ${drag.dragging === index ? "opacity-40" : ""}`}>
              <div className="flex items-center gap-1 pl-2 pr-2 hover:bg-muted/50 sm:pl-3">
                <DragHandle title={w["forms.build.drag"]} {...drag.handle(index)} />
                <OpenButton isOpen={isOpen} onPress={() => setOpen(isOpen ? null : question.id)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-1.5 text-left">
                  <Icon className="size-4.5 shrink-0 text-muted-foreground" label={w[`forms.kind.${question.kind}`]} />
                  <span className={`min-w-0 flex-1 truncate ${question.label ? "" : "text-muted-foreground"} ${question.kind === "heading" ? "font-bold" : "font-medium"}`}>{name}</span>
                  {question.isPrivate ? <Badge className="max-sm:hidden">{w["forms.build.private"]}</Badge> : null}
                  {question.isRequired ? <Badge className="max-sm:hidden">{w["forms.build.required"]}</Badge> : null}
                  <IconChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </OpenButton>
                <IconButton aria-label={word("core.admin.up", { name })} disabled={index === 0} onClick={() => move(index, index - 1)} className="min-h-9!">
                  <IconArrowUp className="size-4" />
                </IconButton>
                <IconButton aria-label={word("core.admin.down", { name })} disabled={index === questions.length - 1} onClick={() => move(index, index + 1)} className="min-h-9!">
                  <IconArrowDown className="size-4" />
                </IconButton>
              </div>
              {isOpen ? (
                <Panel
                  question={question}
                  kinds={kinds}
                  words={w}
                  onChange={(next) => change(question.id, next)}
                  onCopy={() => {
                    const id = newId();
                    onChange(questions.toSpliced(index + 1, 0, { ...question, id, label: fillWords(w["forms.build.copied"], { name: question.label }) }));
                    setOpen(id);
                  }}
                  onRemove={() => {
                    onChange(questions.filter((other) => other.id !== question.id));
                    setOpen(null);
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="p-4 sm:px-6 sm:py-5">
        {adding ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {kinds.map((kind) => {
              const Icon = ICONS[kind];
              return (
                <li key={kind}>
                  <button type="button" onClick={() => add(kind)} className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[min(var(--radius-control),0.75rem)] border border-border bg-card px-3 py-2 text-left text-sm font-semibold leading-tight transition-colors hover:border-muted-foreground/60 hover:bg-muted">
                    <Icon className="size-4.5 shrink-0 text-muted-foreground" />
                    {w[`forms.kind.${kind}`]}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" tone="secondary" onClick={() => setAdding(true)}>
              <IconPlus className="size-4.5" />
              {w["forms.build.add"]}
            </Button>
            <Button type="button" tone="ghost" onClick={() => add("heading")}>
              {w["forms.build.addPart"]}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

interface PanelProps {
  readonly question: Question;
  readonly kinds: readonly QuestionKind[];
  readonly words: BuilderWords;
  readonly onChange: (next: Partial<Question>) => void;
  readonly onCopy: () => void;
  readonly onRemove: () => void;
}

/** One question's settings. */
function Panel({ question, kinds, words: w, onChange, onCopy, onRemove }: PanelProps) {
  const { kind } = question;
  const listId = useId();
  const asks = kind !== "heading";
  return (
    <div className="grid gap-5 border-t border-border bg-muted/40 px-5 py-5 sm:px-6">
      <Field label={w[kind === "heading" ? "forms.build.labelHeading" : kind === "agree" ? "forms.build.labelAgree" : "forms.build.label"]}>
        {(ids) =>
          kind === "agree" ? (
            <TextArea {...ids} value={question.label} onChange={(event) => onChange({ label: event.target.value })} rows={2} maxLength={600} autoFocus={!question.label} />
          ) : (
            <Input {...ids} value={question.label} onChange={(event) => onChange({ label: event.target.value })} onKeyDown={stay} maxLength={200} autoFocus={!question.label} />
          )
        }
      </Field>
      {hasOptions(kind) ? (
        <Field label={w["forms.build.options"]} hint={w["forms.build.optionsHint"]}>
          {(ids) => <TextArea {...ids} value={question.options.join("\n")} onChange={(event) => onChange({ options: event.target.value.split("\n") })} rows={Math.min(10, Math.max(4, question.options.length + 1))} />}
        </Field>
      ) : null}
      <Field label={w[asks ? "forms.build.hint" : "forms.build.hintHeading"]}>
        {(ids) => <Input {...ids} value={question.hint} onChange={(event) => onChange({ hint: event.target.value })} onKeyDown={stay} maxLength={400} />}
      </Field>
      {kind === "agree" ? (
        <Field label={w["forms.build.href"]} hint={w["forms.build.hrefHint"]}>
          {(ids) => <Input {...ids} value={question.href} onChange={(event) => onChange({ href: event.target.value })} onKeyDown={stay} maxLength={500} placeholder="/privacy" />}
        </Field>
      ) : null}
      {asks ? (
        <div className="@container">
          <div className="grid gap-x-8 gap-y-4 @xl:grid-cols-2">
            <Switch checked={question.isRequired} onChange={(event) => onChange({ isRequired: event.target.checked })} label={w["forms.build.required"]} />
            {canBeHalf(kind) ? <Switch checked={question.isHalf} onChange={(event) => onChange({ isHalf: event.target.checked })} label={w["forms.build.half"]} hint={w["forms.build.halfHint"]} /> : null}
            <Switch checked={question.isPrivate} onChange={(event) => onChange({ isPrivate: event.target.checked })} label={w["forms.build.private"]} hint={w["forms.build.privateHint"]} />
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-border pt-4">
        {asks ? (
          <label htmlFor={listId} className="flex items-center gap-3 text-sm font-semibold">
            {w["forms.build.kind"]}
            <Select id={listId} value={kind} onChange={(event) => onChange({ kind: event.target.value as QuestionKind })} className="h-10! w-auto!">
              {kinds
                .filter((other) => other !== "heading")
                .map((other) => (
                  <option key={other} value={other}>
                    {w[`forms.kind.${other}`]}
                  </option>
                ))}
            </Select>
          </label>
        ) : (
          <span />
        )}
        <span className="flex gap-1">
          <Button type="button" tone="ghost" size="sm" onClick={onCopy}>
            <IconCopy className="size-4" />
            {w["forms.build.copy"]}
          </Button>
          <Button type="button" tone="ghost" size="sm" className="text-danger" onClick={onRemove}>
            <IconTrash className="size-4" />
            {w["forms.build.remove"]}
          </Button>
        </span>
      </div>
    </div>
  );
}

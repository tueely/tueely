/**
 * What a form asks, and what came back. The admin's builder, the form on
 * the site and the server all use this, so nothing here needs a database or
 * a browser.
 */
import { isRecord, readAddress, readRows, readText } from "../../core/index.js";

/** A "heading" asks nothing: it starts a new part of the form. */
export const QUESTION_KINDS = ["name", "email", "phone", "address", "text", "long", "number", "date", "choice", "choices", "service", "agree", "file", "heading"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface Question {
  /** Stays the same when the owner changes the words. */
  readonly id: string;
  readonly kind: QuestionKind;
  /** The question. For a heading, what the part is about. For "agree", what they agree to. */
  readonly label: string;
  readonly hint: string;
  readonly isRequired: boolean;
  /** Takes half the width on a wide screen, beside another that does. */
  readonly isHalf: boolean;
  /** Left out of emails, and of what the visitor's browser keeps until it's sent. For health, money, anything that shouldn't travel. */
  readonly isPrivate: boolean;
  /** For "choice" and "choices". */
  readonly options: readonly string[];
  /** For "agree": the page that says it all. */
  readonly href: string;
}

/** One question as it was asked, and its answer. A heading comes along so the answers read like the form did. */
export interface Answer {
  readonly id: string;
  readonly kind: QuestionKind;
  readonly label: string;
  /** As people read it: "Mornings, Saturdays". A date is "2026-12-24". Empty when it was left out. */
  readonly text: string;
  readonly isPrivate?: true;
  /** The file they sent, in core's storage. */
  readonly file?: string;
}

export const MOST_QUESTIONS = 80;
export const MOST_OPTIONS = 60;

/** Reads stored questions, dropping what makes no sense. */
export function readQuestions(value: unknown): Question[] {
  return readRows(value, MOST_QUESTIONS, (entry, id) => {
    const kind = entry.kind as QuestionKind;
    if (!QUESTION_KINDS.includes(kind)) return null;
    const asks = kind !== "heading";
    return {
      id,
      kind,
      label: readText(entry.label, kind === "agree" ? 600 : 200),
      hint: readText(entry.hint, 400),
      isRequired: asks && entry.isRequired === true,
      isHalf: asks && HALVES.has(kind) && entry.isHalf === true,
      isPrivate: asks && entry.isPrivate === true,
      options: hasOptions(kind) ? [...new Set((Array.isArray(entry.options) ? entry.options : []).map((option) => readText(option, 160)).filter(Boolean))].slice(0, MOST_OPTIONS) : [],
      href: kind === "agree" ? readAddress(entry.href) : "",
    };
  });
}

/** The kinds short enough to sit two on a line. */
const HALVES: ReadonlySet<QuestionKind> = new Set(["name", "email", "phone", "text", "number", "date", "choice", "service", "file"]);
export const canBeHalf = (kind: QuestionKind) => HALVES.has(kind);
export const hasOptions = (kind: QuestionKind) => kind === "choice" || kind === "choices";

/** What's missing before a form can be used, and in which question. */
export function questionProblem(questions: readonly Question[]): { readonly id: string | null; readonly problem: "none" | "label" | "options" } | null {
  if (!questions.some((question) => question.kind !== "heading")) return { id: null, problem: "none" };
  const unnamed = questions.find((question) => !question.label);
  if (unnamed) return { id: unnamed.id, problem: "label" };
  const empty = questions.find((question) => hasOptions(question.kind) && question.options.length < 2);
  return empty ? { id: empty.id, problem: "options" } : null;
}

/** A part of a form: its heading, and the questions under it. The first has none when the form starts with a question. */
export interface FormPart<Q extends Pick<Question, "kind"> = Question> {
  readonly heading: Q | null;
  readonly questions: readonly Q[];
}

/** Works for questions, and for answers. */
export function formParts<Q extends Pick<Question, "kind">>(questions: readonly Q[]): FormPart<Q>[] {
  const parts: { heading: Q | null; questions: Q[] }[] = [];
  for (const question of questions) {
    if (question.kind === "heading") parts.push({ heading: question, questions: [] });
    else if (parts.length === 0) parts.push({ heading: null, questions: [question] });
    else parts.at(-1)!.questions.push(question);
  }
  return parts;
}

/** Reads stored answers. */
export function readAnswers(value: unknown): Answer[] {
  return (Array.isArray(value) ? value : []).filter(isRecord).map((entry) => ({
    id: readText(entry.id, 24),
    kind: QUESTION_KINDS.includes(entry.kind as QuestionKind) ? (entry.kind as QuestionKind) : "text",
    label: readText(entry.label, 600),
    text: typeof entry.text === "string" ? entry.text : "",
    ...(entry.isPrivate === true ? { isPrivate: true as const } : {}),
    ...(typeof entry.file === "string" ? { file: entry.file } : {}),
  }));
}

/**
 * Who sent it: the first name, email and phone number on the form. `greet`
 * is the name nearest before the email, since a form about a child asks for
 * the child's name first and the parent's beside the address.
 */
export function whoSent(answers: readonly Answer[]): { readonly name: string; readonly email: string; readonly phone: string; readonly greet: string } {
  const first = (kind: QuestionKind) => answers.find((answer) => answer.kind === kind && answer.text)?.text ?? "";
  const email = answers.findIndex((answer) => answer.kind === "email" && answer.text);
  const near = answers.slice(0, Math.max(0, email)).findLast((answer) => answer.kind === "name" && answer.text);
  return { name: first("name"), email: first("email"), phone: first("phone"), greet: near?.text ?? first("name") };
}

/** The answers without empty ones, and without headings that have nothing left under them. */
export function answered(answers: readonly Answer[]): Answer[] {
  return answers.filter((answer, index) => {
    if (answer.kind !== "heading") return answer.text !== "";
    const next = answers.slice(index + 1);
    const end = next.findIndex((other) => other.kind === "heading");
    return (end < 0 ? next : next.slice(0, end)).some((other) => other.text !== "");
  });
}

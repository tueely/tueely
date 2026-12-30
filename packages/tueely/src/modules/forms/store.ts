// Forms and what people sent with them, in the database.
import { isEmailAddress, isLocalDate, localDate, localeRegion, normalizePhone, parseJson, type ResolvedSite } from "../../core/index.js";
import { deleteFiles, formText, freeSlug, newId, saveAttachment, sqlContains, type Database, type FileProblem, type StoredFile, type TueelyServerContext } from "../../server/index.js";
import { questionProblem, readAnswers, readQuestions, whoSent, type Answer, type Question } from "./questions.js";

export type FormPlace = "header" | "footer" | "none";
export const FORM_PLACES: readonly FormPlace[] = ["header", "footer", "none"];

export interface OwnForm {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  /** Markdown. */
  readonly intro: string;
  readonly questions: readonly Question[];
  readonly button: string;
  /** Markdown. */
  readonly thanks: string;
  readonly notify: string;
  readonly reply: string;
  readonly isOpen: boolean;
  /** Whether it has ever been open. People have its address from then on. */
  readonly hasOpened: boolean;
  readonly closesOn: string | null;
  readonly closedText: string;
  readonly keepMonths: number;
  readonly place: FormPlace;
  readonly updatedAt: string;
}

interface FormRow {
  id: string;
  slug: string;
  title: string;
  intro: string;
  questions: string;
  button: string;
  thanks: string;
  notify: string;
  reply: string;
  is_open: number;
  has_opened: number;
  closes_on: string | null;
  closed_text: string;
  keep_months: number;
  place: FormPlace;
  updated_at: string;
}

const toForm = (row: FormRow): OwnForm => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  intro: row.intro,
  questions: readQuestions(parseJson(row.questions)),
  button: row.button,
  thanks: row.thanks,
  notify: row.notify,
  reply: row.reply,
  isOpen: row.is_open === 1,
  hasOpened: row.is_open === 1 || row.has_opened === 1,
  closesOn: row.closes_on,
  closedText: row.closed_text,
  keepMonths: Number(row.keep_months),
  place: row.place,
  updatedAt: row.updated_at,
});

export interface ListedForm extends OwnForm {
  /** How many answers it has, and how many nobody has looked at. */
  readonly answers: number;
  readonly fresh: number;
}

/** Every form, the open ones first. */
export async function listForms(db: Database): Promise<ListedForm[]> {
  const { results } = await db
    .prepare(
      `SELECT f.*, COUNT(a.id) AS answers, COALESCE(SUM(a.status = 'new'), 0) AS fresh
       FROM forms_forms f LEFT JOIN forms_answers a ON a.form_id = f.id GROUP BY f.id ORDER BY f.is_open DESC, f.title`,
    )
    .all<FormRow & { answers: number; fresh: number }>();
  return results.map((row) => ({ ...toForm(row), answers: Number(row.answers), fresh: Number(row.fresh) }));
}

export async function getForm(db: Database, by: { readonly id: string } | { readonly slug: string }): Promise<OwnForm | null> {
  const [column, value] = "id" in by ? ["id", by.id] : ["slug", by.slug];
  const row = await db.prepare(`SELECT * FROM forms_forms WHERE ${column} = ?`).bind(value).first<FormRow>();
  return row ? toForm(row) : null;
}

/** Whether people can fill it in today. */
export function takesAnswers(site: ResolvedSite, form: Pick<OwnForm, "isOpen" | "closesOn">, now: number = Date.now()): boolean {
  return form.isOpen && (form.closesOn === null || form.closesOn >= localDate(now, site.site.timezone));
}

export type FormInput = Omit<OwnForm, "id" | "slug" | "hasOpened" | "updatedAt">;
export type SavedForm = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: "title" | "date" | "notify" | "none" | "label" | "options"; readonly question?: string };

/** Adds a form, or changes one. Its address follows its title until it's first opened. */
export async function saveForm(db: Database, id: string | null, input: FormInput): Promise<SavedForm> {
  const title = input.title.trim().slice(0, 120);
  if (!title) return { ok: false, problem: "title" };
  if (input.closesOn && !isLocalDate(input.closesOn)) return { ok: false, problem: "date" };
  const notify = readAddresses(input.notify);
  if (!notify) return { ok: false, problem: "notify" };
  const questions = readQuestions(input.questions);
  const wrong = questionProblem(questions);
  if (wrong) return { ok: false, problem: wrong.problem, ...(wrong.id ? { question: wrong.id } : {}) };
  const before = id ? await getForm(db, { id }) : null;
  const slug = before?.hasOpened ? before.slug : await freeSlug(db, "forms_forms", title, { id, otherwise: "form" });
  const values = [slug, title, input.intro, JSON.stringify(questions), input.button, input.thanks, notify.join(", "), input.reply, input.isOpen ? 1 : 0, before?.hasOpened || input.isOpen ? 1 : 0, input.closesOn || null, input.closedText, Math.min(120, Math.max(0, Math.trunc(input.keepMonths))), input.place];
  if (id) {
    await db
      .prepare(
        "UPDATE forms_forms SET slug = ?, title = ?, intro = ?, questions = ?, button = ?, thanks = ?, notify = ?, reply = ?, is_open = ?, has_opened = ?, closes_on = ?, closed_text = ?, keep_months = ?, place = ?, updated_at = ? WHERE id = ?",
      )
      .bind(...values, new Date().toISOString(), id)
      .run();
    return { ok: true, id };
  }
  const added = newId();
  await db
    .prepare("INSERT INTO forms_forms (slug, title, intro, questions, button, thanks, notify, reply, is_open, has_opened, closes_on, closed_text, keep_months, place, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(...values, added)
    .run();
  return { ok: true, id: added };
}

/** Up to five email addresses with commas or spaces between, or null when one isn't. */
export function readAddresses(typed: string): string[] | null {
  const parts = [...new Set(typed.split(/[\s,;]+/).filter(Boolean).map((part) => part.toLowerCase()))].slice(0, 5);
  return parts.every(isEmailAddress) ? parts : null;
}

/** Deletes a form with everything people sent. */
export async function deleteForm(tueely: TueelyServerContext, id: string): Promise<void> {
  const { results } = await tueely.db.prepare("SELECT answers FROM forms_answers WHERE form_id = ? AND answers LIKE '%\"file\":%'").bind(id).all<{ answers: string }>();
  await deleteFiles(tueely, filesIn(results));
  await tueely.db.prepare("DELETE FROM forms_forms WHERE id = ?").bind(id).run();
}

export const ANSWER_STATUSES = ["new", "doing", "done", "dropped"] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

/** What staff can do next with what someone sent. */
export const ANSWER_NEXT: Record<AnswerStatus, readonly AnswerStatus[]> = {
  new: ["doing", "done", "dropped"],
  doing: ["done", "dropped"],
  done: ["doing"],
  dropped: ["new"],
};

export interface SentAnswers {
  readonly id: string;
  readonly formId: string;
  readonly formTitle: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly answers: readonly Answer[];
  readonly status: AnswerStatus;
  readonly staffNote: string;
  readonly createdAt: string;
}

const SENT = "a.id, a.form_id AS formId, f.title AS formTitle, a.name, a.email, a.phone, a.answers, a.status, a.staff_note AS staffNote, a.created_at AS createdAt";
const toSent = (row: Omit<SentAnswers, "answers"> & { readonly answers: string }): SentAnswers => ({ ...row, answers: readAnswers(parseJson(row.answers)) });

export interface AnswerFilter {
  readonly form?: string | null;
  readonly status?: AnswerStatus | null;
  /** Somebody's name, email or phone number, or part of it. */
  readonly search?: string;
  readonly limit?: number;
  readonly offset?: number;
}

/** What people sent, the newest first. */
export async function listAnswers(db: Database, { form = null, status = null, search = "", limit = 50, offset = 0 }: AnswerFilter = {}): Promise<SentAnswers[]> {
  const { results } = await db
    .prepare(
      `SELECT ${SENT} FROM forms_answers a JOIN forms_forms f ON f.id = a.form_id
       WHERE (?1 IS NULL OR a.form_id = ?1) AND (?2 IS NULL OR a.status = ?2)
         AND (?3 = '' OR ${["a.name", "a.email", "a.phone"].map((column) => sqlContains(column, "?3")).join(" OR ")})
       ORDER BY a.created_at DESC, a.id LIMIT ?4 OFFSET ?5`,
    )
    .bind(form, status, search.trim(), limit, offset)
    .all<Omit<SentAnswers, "answers"> & { answers: string }>();
  return results.map(toSent);
}

export async function getAnswer(db: Database, id: string): Promise<SentAnswers | null> {
  const row = await db.prepare(`SELECT ${SENT} FROM forms_answers a JOIN forms_forms f ON f.id = a.form_id WHERE a.id = ?`).bind(id).first<Omit<SentAnswers, "answers"> & { answers: string }>();
  return row ? toSent(row) : null;
}

/** Moves what someone sent on. False when a colleague did first. */
export async function setAnswerStatus(db: Database, id: string, from: AnswerStatus, to: AnswerStatus): Promise<boolean> {
  if (!ANSWER_NEXT[from].includes(to)) return false;
  return (await db.prepare("UPDATE forms_answers SET status = ?, updated_at = ? WHERE id = ? AND status = ? RETURNING id").bind(to, new Date().toISOString(), id, from).first()) !== null;
}

export async function saveAnswerNote(db: Database, id: string, note: string): Promise<void> {
  await db.prepare("UPDATE forms_answers SET staff_note = ? WHERE id = ?").bind(note.slice(0, 2000), id).run();
}

/** Deletes what someone sent, with its files. */
export async function deleteAnswer(tueely: TueelyServerContext, id: string): Promise<void> {
  const row = await tueely.db.prepare("SELECT id, answers FROM forms_answers WHERE id = ?").bind(id).first<{ id: string; answers: string }>();
  if (row) await forget(tueely, [row]);
}

/** Up to a hundred answers. Their files go first: after the answers, nothing would say they're there. */
async function forget(tueely: TueelyServerContext, rows: readonly { readonly id: string; readonly answers: string }[]): Promise<void> {
  await deleteFiles(tueely, filesIn(rows));
  await tueely.db.prepare(`DELETE FROM forms_answers WHERE id IN (${rows.map(() => "?").join(", ")})`).bind(...rows.map((row) => row.id)).run();
}

const filesIn = (rows: readonly { readonly answers: string }[]) => rows.flatMap((row) => readAnswers(parseJson(row.answers)).map((answer) => answer.file ?? null));

/** Deletes answers older than their form keeps them, a hundred at a time. */
export async function sweepAnswers(tueely: TueelyServerContext): Promise<void> {
  const { results } = await tueely.db
    .prepare(
      `SELECT a.id, a.answers FROM forms_answers a JOIN forms_forms f ON f.id = a.form_id
       WHERE f.keep_months > 0 AND a.created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || f.keep_months || ' months') LIMIT 100`,
    )
    .all<{ id: string; answers: string }>();
  if (results.length > 0) await forget(tueely, results);
}

/** What one question can be answered with, when that isn't in the question itself. */
export interface Choosable {
  readonly value: string;
  readonly label: string;
}

export type AnswerProblem = "required" | "email" | "phone" | "number" | "date" | "choice" | "agree" | `file.${Extract<FileProblem, "type" | "size" | "full">}`;

/** A question's field in the form. */
export const fieldName = (question: Pick<Question, "id">) => `q-${question.id}`;

export interface CheckedAnswers {
  readonly answers: readonly Answer[];
  /** By question: what's wrong with its answer. */
  readonly problems: Readonly<Record<string, AnswerProblem>>;
  /** Files to keep once nothing is wrong. */
  readonly files: ReadonlyMap<string, File>;
}

/** Checks what someone typed against what the form asks. `services` is what a "service" question offers. */
export function checkAnswers(site: ResolvedSite, questions: readonly Question[], form: FormData, services: readonly Choosable[]): CheckedAnswers {
  const problems: Record<string, AnswerProblem> = {};
  const files = new Map<string, File>();
  const answers = questions.map((question): Answer => {
    const { id, kind, label } = question;
    const name = fieldName(question);
    const base = { id, kind, label, ...(question.isPrivate ? { isPrivate: true as const } : {}) };
    const typed = formText(form, name, kind === "long" ? 5000 : 300);
    const wrong = (problem: AnswerProblem): Answer => {
      problems[id] = problem;
      return { ...base, text: "" };
    };
    if (kind === "heading") return { ...base, text: "" };
    if (kind === "file") {
      const file = form.get(name);
      if (!(file instanceof File) || file.size === 0) return question.isRequired ? wrong("required") : { ...base, text: "" };
      files.set(id, file);
      return { ...base, text: file.name.slice(0, 120) };
    }
    if (kind === "agree") return typed ? { ...base, text: site.t("forms.yes") } : question.isRequired ? wrong("agree") : { ...base, text: "" };
    if (kind === "choices") {
      const chosen = question.options.filter((option) => form.getAll(name).includes(option));
      return chosen.length > 0 || !question.isRequired ? { ...base, text: chosen.join(", ") } : wrong("choice");
    }
    if (!typed) return question.isRequired ? wrong(kind === "choice" || kind === "service" ? "choice" : "required") : { ...base, text: "" };
    if (kind === "choice") return question.options.includes(typed) ? { ...base, text: typed } : wrong("choice");
    if (kind === "service") {
      const service = services.find((entry) => entry.value === typed);
      return service ? { ...base, text: service.label } : wrong("choice");
    }
    if (kind === "email") return isEmailAddress(typed.toLowerCase()) ? { ...base, text: typed.toLowerCase() } : wrong("email");
    if (kind === "phone") {
      const phone = normalizePhone(typed, localeRegion(site.site.locale));
      return phone || typed.replace(/\D/g, "").length >= 6 ? { ...base, text: phone ?? typed.slice(0, 40) } : wrong("phone");
    }
    if (kind === "number") return /^-?\d{1,12}([.,]\d{1,4})?$/.test(typed) ? { ...base, text: typed } : wrong("number");
    if (kind === "date") return isLocalDate(typed) ? { ...base, text: typed } : wrong("date");
    return { ...base, text: typed };
  });
  return { answers, problems, files };
}

export type KeptAnswers = { readonly ok: true; readonly id: string; readonly answers: readonly Answer[] } | { readonly ok: false; readonly question: string; readonly problem: AnswerProblem };

/** Keeps what someone sent, and the files with it. */
export async function keepAnswers(tueely: TueelyServerContext, form: Pick<OwnForm, "id">, { answers, files }: Pick<CheckedAnswers, "answers" | "files">): Promise<KeptAnswers> {
  const stored = new Map<string, StoredFile>();
  for (const [question, file] of files) {
    const saved = await saveAttachment(tueely, file, "forms.answers");
    if (!saved.ok) {
      await deleteFiles(tueely, [...stored.values()].map((other) => other.id));
      return { ok: false, question, problem: `file.${saved.problem}` };
    }
    stored.set(question, saved.file);
  }
  const kept = answers.map((answer) => {
    const file = stored.get(answer.id);
    return file ? { ...answer, text: file.name, file: file.id } : answer;
  });
  const { name, email, phone } = whoSent(kept);
  const id = newId();
  await tueely.db.prepare("INSERT INTO forms_answers (id, form_id, name, email, phone, answers) VALUES (?, ?, ?, ?, ?, ?)").bind(id, form.id, name, email, phone, JSON.stringify(kept)).run();
  return { ok: true, id, answers: kept };
}

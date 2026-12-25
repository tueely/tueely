import { describe, expect, it } from "vitest";
import { createModules } from "../../features/index.js";
import { restaurant } from "../../presets/index.js";
import type { OutgoingMail } from "../../server/index.js";
import { rows, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { savePage } from "../website/server.js";
import { allLinks } from "../website/server.js";
import { questionProblem, readQuestions, whoSent, type Question } from "./questions.js";
import * as answerPage from "./routes/admin-answer.js";
import * as editor from "./routes/admin-form.js";
import * as download from "./routes/download.js";
import * as page from "./routes/form.js";
import { STARTERS, starterForm } from "./starters.js";
import { deleteForm, getAnswer, getForm, listAnswers, saveForm, setAnswerStatus, sweepAnswers, takesAnswers, type FormInput } from "./store.js";

const config = {
  preset: restaurant(),
  site: { name: "Example Café", url: "https://demo.example", locale: "en-CA", timezone: "America/Toronto", contact: { email: "hello@example.com" } },
  modules: createModules(["forms", "services", "website"]),
  admin: true,
  mail: { from: "noreply@example.com" },
} as const;

const question = (id: string, kind: Question["kind"], more: Partial<Question> = {}): Question => ({ id, kind, label: id, hint: "", isRequired: false, isHalf: false, isPrivate: false, options: [], href: "", ...more });
const EMPTY: FormInput = { title: "Join us", intro: "", questions: [], button: "", thanks: "", notify: "", reply: "", isOpen: true, closesOn: null, closedText: "", keepMonths: 0, place: "none" };
const ASKS = [
  question("who", "heading", { label: "Who's joining" }),
  question("child", "name", { isRequired: true }),
  question("born", "date", { isRequired: true }),
  question("days", "choices", { options: ["Monday", "Wednesday"], isRequired: true }),
  question("reach", "heading", { label: "You" }),
  question("parent", "name", { isRequired: true }),
  question("email", "email", { isRequired: true }),
  question("health", "long", { isPrivate: true }),
  question("rules", "agree", { isRequired: true }),
  question("letter", "file"),
];

async function setUp(more: Partial<FormInput> = {}, questions: readonly Question[] = ASKS) {
  const { db, sqlite } = testDatabase("forms", "services", "website");
  const mails: OutgoingMail[] = [];
  const { context, tueely, waited } = testContext(config, { db, env: { EMAIL: { send: async (mail: OutgoingMail) => void mails.push(mail) } } });
  const saved = await saveForm(db, null, { ...EMPTY, questions, ...more });
  if (!saved.ok) throw new Error(saved.problem);
  const form = (await getForm(db, { id: saved.id }))!;
  const send = async (answers: Record<string, string | string[] | File>, slug = form.slug) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(answers)) for (const entry of Array.isArray(value) ? value : [value]) body.append(name === "website" ? name : `q-${name}`, entry);
    const result = await page.action({ context, params: { form: slug }, request: new Request(`https://demo.example/forms/${slug}`, { method: "POST", body, headers: { "CF-Connecting-IP": "203.0.113.9" } }) } as never);
    await Promise.all(waited);
    return result;
  };
  return { db, sqlite, context, tueely, form, send, mails };
}
const GOOD = { child: "Mila Chen", born: "2017-04-02", days: ["Wednesday", "Monday"], parent: "Jo Chen", email: "Jo@Example.com", rules: "yes" };

describe("questions", () => {
  it("drop what makes no sense, and keep the rest", () => {
    const read = readQuestions([{ id: "a", kind: "choice", label: " Which? ", options: ["One", "One", "", "Two"], isRequired: true, isHalf: true }, { id: "a", kind: "long", label: "Why?", isHalf: true }, { kind: "password", label: "No" }, null, { id: "b", kind: "agree", label: "Yes", href: "javascript:alert(1)" }]);
    expect(read).toMatchObject([
      { id: "a", kind: "choice", label: "Which?", options: ["One", "Two"], isRequired: true, isHalf: true },
      { kind: "long", isHalf: false, options: [] },
      { id: "b", href: "" },
    ]);
    expect(new Set(read.map((entry) => entry.id)).size).toBe(3);
    expect(readQuestions("nothing")).toEqual([]);
  });

  it("say what's missing before a form can be used", () => {
    expect(questionProblem([question("a", "heading")])).toEqual({ id: null, problem: "none" });
    expect(questionProblem([question("a", "text", { label: "" })])).toEqual({ id: "a", problem: "label" });
    expect(questionProblem([question("a", "choice", { options: ["Only"] })])).toEqual({ id: "a", problem: "options" });
    expect(questionProblem(ASKS)).toBeNull();
  });

  it("know whose form it is, and whose address", () => {
    const say = (kind: Question["kind"], text: string) => ({ id: text, kind, label: "", text });
    expect(whoSent([say("name", "Mila Chen"), say("name", "Jo Chen"), say("email", "jo@example.com"), say("name", "Aunt May")])).toMatchObject({ name: "Mila Chen", greet: "Jo Chen", email: "jo@example.com" });
    expect(whoSent([say("email", "a@example.com"), say("name", "Sam")])).toMatchObject({ name: "Sam", greet: "Sam" });
  });
});

describe("the ready-made forms", () => {
  it.each(STARTERS.filter((starter) => starter !== "empty"))("%s can be used as it is", (starter) => {
    const { tueely } = testContext(config);
    const form = starterForm(tueely.site, starter);
    expect(questionProblem(readQuestions(form.questions))).toBeNull();
    // Nothing falls back to its wording key.
    expect(JSON.stringify(form)).not.toMatch(/forms\.starter|core\./);
    expect(form.questions.some((entry) => entry.kind === "email")).toBe(true);
  });
});

describe("sending a form", () => {
  it("keeps the answers, tells the business, and writes back", async () => {
    const { db, send, mails, sqlite } = await setUp({ thanks: "See you **Monday**." });
    sqlite.prepare("INSERT INTO core_settings (key, value) VALUES ('core.mail', ?)").run(JSON.stringify({ on: { "forms.reply": true } }));
    const result = await send({ ...GOOD, health: "Allergic to walnuts", letter: new File([new TextEncoder().encode("%PDF-1.7 letter")], "Letter.pdf") });
    // Thanks go to whoever filled it in, not to the child it's about.
    expect(result).toEqual({ ok: true, title: "Thank you, Jo", text: "See you **Monday**." });
    const [kept] = await listAnswers(db);
    expect(kept).toMatchObject({ name: "Mila Chen", email: "jo@example.com", status: "new", formTitle: "Join us" });
    const byId = Object.fromEntries(kept!.answers.map((answer) => [answer.id, answer]));
    expect(byId).toMatchObject({ days: { text: "Monday, Wednesday" }, health: { text: "Allergic to walnuts", isPrivate: true }, rules: { text: "Yes" }, letter: { text: "Letter.pdf" } });
    expect(rows(sqlite, "SELECT id, permission FROM core_files")).toEqual([{ id: byId.letter!.file, permission: "forms.answers" }]);

    const [toUs, toThem] = [mails.find((mail) => mail.to.includes("hello@example.com")), mails.find((mail) => mail.to.includes("jo@example.com"))];
    expect(toUs).toMatchObject({ subject: "Join us: Mila Chen", replyTo: "jo@example.com" });
    expect(toUs!.text).toContain("April 2, 2017");
    expect(toUs!.text).not.toContain("walnuts");
    expect(toUs!.text).toContain("aren’t in this email");
    expect(toUs!.text).toContain(`https://demo.example/admin/answers/${kept!.id}`);
    expect(toThem!.text).toMatch(/^Hello Jo,/m);
    expect(toThem!.text).not.toContain("Mila");
  });

  it("is found again by name, email or phone, however long", async () => {
    const { db, send } = await setUp();
    // Longer than D1 looks for with LIKE.
    const email = "jo.with.a.long.name@a-department.of-a-university.example.edu";
    await send({ ...GOOD, email });
    const found = async (search: string) => (await listAnswers(db, { search })).map((answers) => answers.name);
    expect(await found("mila")).toEqual(["Mila Chen"]);
    expect(await found(email.toUpperCase())).toEqual(["Mila Chen"]);
    expect(await found(" ")).toEqual(["Mila Chen"]);
    expect(await found("_ila")).toEqual([]);
  });

  it("marks everything that's wrong at once, and keeps nothing", async () => {
    const { db, send } = await setUp();
    const result = await send({ child: "", born: "2017-02-31", days: ["Sunday"], parent: "Jo", email: "jo", letter: new File(["<html>"], "letter.pdf") });
    expect(result).toMatchObject({ ok: false });
    expect(Object.keys((result as { problems: object }).problems).sort()).toEqual(["born", "child", "days", "email", "rules"]);
    // The file is only looked at once the rest is right.
    expect(await send({ ...GOOD, letter: new File(["<html>"], "letter.pdf") })).toMatchObject({ ok: false, problems: { letter: "Send a PDF, a Word document or a photo." } });
    expect(await listAnswers(db)).toEqual([]);
  });

  it("thanks a bot and forgets it, and stops a flood", async () => {
    const { db, send } = await setUp();
    expect(await send({ ...GOOD, website: "https://spam.example" })).toMatchObject({ ok: true });
    expect(await listAnswers(db)).toEqual([]);
    for (let count = 0; count < 30; count++) await send(GOOD);
    expect(await send(GOOD)).toMatchObject({ ok: false, message: expect.stringContaining("Try again in an hour") });
  });

  it("goes to the form's own addresses when it has some", async () => {
    const { send, mails } = await setUp({ notify: "Club@example.com, club@example.com other@example.com" });
    await send(GOOD);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toEqual(["club@example.com", "other@example.com"]);
  });

  it("stops on its last day, and says why", async () => {
    const { tueely, form, send, db } = await setUp({ closesOn: "2020-01-01", closedText: "It opens again in the spring." });
    expect(takesAnswers(tueely.site, form)).toBe(false);
    expect(takesAnswers(tueely.site, form, Date.parse("2020-01-01T20:00:00Z"))).toBe(true);
    expect(await send(GOOD)).toMatchObject({ ok: false, message: "It opens again in the spring." });
    expect(await listAnswers(db)).toEqual([]);
  });

  it("offers the site's services, with the one they came from chosen", async () => {
    const { db, sqlite, context, form, send } = await setUp({}, [question("name", "name", { isRequired: true }), question("what", "service", { isRequired: true })]);
    const load = async (query = "") => (await page.loader({ context, params: { form: form.slug }, request: new Request(`https://demo.example/forms/join-us${query}`) } as never)).form;
    // Without services there's nothing to ask.
    expect((await load()).questions.map((entry) => entry.id)).toEqual(["name"]);
    expect(await send({ name: "Sam" })).toMatchObject({ ok: true });
    sqlite.exec("INSERT INTO services_items (id, slug, name, price_minor, price_kind) VALUES ('s1', 'drawing', 'Drawing for beginners', 4500, 'fixed')");
    expect(await load("?for=drawing")).toMatchObject({ about: "drawing", questions: [{}, { choices: [{ value: "drawing", label: "Drawing for beginners", detail: "$45" }] }] });
    expect((await load("?for=knitting")).about).toBeNull();
    expect(await send({ name: "Sam" })).toMatchObject({ ok: false });
    expect(await send({ name: "Sam", what: "drawing" })).toMatchObject({ ok: true });
    expect((await listAnswers(db))[0]!.answers.at(-1)).toMatchObject({ text: "Drawing for beginners" });
  });
});

describe("what staff do with it", () => {
  it("moves on, one person at a time, and is deleted with its files", async () => {
    const { db, sqlite, tueely, send, form } = await setUp();
    await send({ ...GOOD, letter: new File([new TextEncoder().encode("%PDF-1.7")], "a.pdf") });
    const { id } = (await listAnswers(db))[0]!;
    expect(await setAnswerStatus(db, id, "new", "doing")).toBe(true);
    expect(await setAnswerStatus(db, id, "new", "dropped")).toBe(false);
    expect(await listAnswers(db, { search: "jo@ex", status: "doing" })).toHaveLength(1);
    expect(await listAnswers(db, { search: "100%" })).toEqual([]);
    await deleteForm(tueely, form.id);
    expect(rows(sqlite, "SELECT id FROM forms_answers UNION SELECT id FROM core_files")).toEqual([]);
  });

  it("goes after the months the form keeps it for", async () => {
    const { db, sqlite, tueely, send } = await setUp({ keepMonths: 3 });
    await send(GOOD);
    await sweepAnswers(tueely);
    expect(await listAnswers(db)).toHaveLength(1);
    await send({ ...GOOD, letter: new File([new TextEncoder().encode("%PDF-1.7")], "a.pdf") });
    sqlite.exec("UPDATE forms_answers SET created_at = '2020-01-01T00:00:00.000Z'");
    await sweepAnswers(tueely);
    expect(rows(sqlite, "SELECT id FROM forms_answers UNION SELECT id FROM core_files")).toEqual([]);
  });

  it("is only for those who may read it", async () => {
    const { db, send, form } = await setUp();
    await send(GOOD);
    const { id } = (await listAnswers(db))[0]!;
    const ask = (route: { loader: unknown }, params: object, cookie: string, context: unknown) =>
      (route.loader as (args: object) => Promise<unknown>)({ context, params, request: new Request("https://demo.example/admin/answers", { headers: { Cookie: cookie } }) });
    const writer = await signedIn(config, db, { id: "editor", name: "Editor", role: "editor" });
    for (const [route, params] of [[answerPage, { answer: id }], [download, { id: form.id }]] as const) await expect(ask(route, params, writer.cookie, writer.context)).rejects.toMatchObject({ status: 403 });
    const manager = await signedIn(config, db, { id: "manager", name: "Manager", role: "manager" });
    const sheet = await ((await ask(download, { id: form.id }, manager.cookie, manager.context)) as Response).text();
    expect(sheet).toContain("Mila Chen");
    expect(sheet.split("\r\n")[0]).toContain("child");
  });
});

describe("writing a form", () => {
  it("starts from a ready-made one, and says which question isn't finished", async () => {
    const { db } = await setUp();
    const manager = await signedIn(config, db, { id: "manager", name: "Manager", role: "manager" });
    const post = (id: string, fields: Record<string, string>) =>
      editor.action({ context: manager.context, params: { id }, request: new Request("https://demo.example/admin/forms/x", { method: "POST", body: new URLSearchParams(fields), headers: { Cookie: manager.cookie, Origin: "https://demo.example" } }) } as never);
    const started = await post("new", { starter: "joining" }).catch((response: Response) => response);
    const id = (started as Response).headers.get("Location")!.split("/").at(-1)!;
    const form = (await getForm(db, { id }))!;
    // Nobody can send it until the owner opens it.
    expect(form).toMatchObject({ title: "Join us", slug: "join-us-2", isOpen: false });
    const unfinished = form.questions.map((entry, index) => (index === 1 ? { ...entry, label: " " } : entry));
    expect(await post(id, { title: "Join", questions: JSON.stringify(unfinished) })).toMatchObject({ ok: false, question: form.questions[1]!.id, field: "label" });
    expect(await post(id, { title: "Join", questions: "{" })).toMatchObject({ ok: false, field: "none" });
    expect(await post(id, { title: "Autumn term", questions: JSON.stringify(form.questions), isOpen: "1", place: "header", notify: "not an address" })).toMatchObject({ ok: false, field: "notify" });
    expect(await post(id, { title: "Autumn term", questions: JSON.stringify(form.questions), isOpen: "1", place: "header" })).toMatchObject({ ok: true });
    expect(await getForm(db, { id })).toMatchObject({ slug: "autumn-term", isOpen: true });
    // Once people have its address, a new title leaves that alone.
    await post(id, { title: "Winter term", questions: JSON.stringify(form.questions), isOpen: "1", place: "header" });
    expect(await getForm(db, { id })).toMatchObject({ title: "Winter term", slug: "autumn-term" });
    // Also when it's closed for the summer, and given next year's title before it opens again.
    await post(id, { title: "Winter term", questions: JSON.stringify(form.questions), place: "header" });
    await post(id, { title: "Next year", questions: JSON.stringify(form.questions), place: "header" });
    expect(await getForm(db, { id })).toMatchObject({ title: "Next year", slug: "autumn-term", isOpen: false });
  });

  it("puts an open form in the menu it's meant for", async () => {
    const { db, context, form } = await setUp({ place: "header" });
    await savePage(db, null, { title: "About", slug: "", intro: "", body: "", imageUrl: null, imageAlt: "", place: "header", showsPeople: false, isPublished: true }, new Set());
    const links = await allLinks(context);
    expect(links.map((link) => link.href).slice(-2)).toEqual([`/forms/${form.slug}`, "/about"]);
    await saveForm(db, form.id, { ...form, isOpen: false });
    expect((await allLinks(context)).some((link) => link.href.startsWith("/forms"))).toBe(false);
  });
});

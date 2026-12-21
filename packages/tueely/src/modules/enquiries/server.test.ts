import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { resolveSite } from "../../core/index.js";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, testContext, testDatabase } from "../../testing/index.js";
import { enquiries } from "./index.js";
import ContactPage, { action, loader } from "./routes/contact.js";
import { createEnquiry, listEnquiries, setEnquiryStatus, type EnquiryInput } from "./server.js";

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;
let context: ReturnType<typeof testContext>["context"];

beforeEach(() => {
  ({ db, sqlite } = testDatabase("enquiries"));
  ({ tueely, context } = testContext(
    { site: { name: "Demo Kitchen", contact: { phone: "+1 416 555 0100", email: "hello@demo.example" } }, modules: [enquiries({ quotes: true })] },
    { db },
  ));
});

const message = (overrides: Partial<EnquiryInput> = {}): EnquiryInput => ({ name: "Priya", phone: "", email: "priya@example.com", message: "Do you do gluten-free naan?", ...overrides });

describe("the module", () => {
  it("adds a quote page only when asked to", () => {
    expect(resolveSite({ site: { name: "T" }, modules: [enquiries()] }).hasRoute("enquiries.quote")).toBe(false);
    expect(resolveSite({ site: { name: "T" }, modules: [enquiries({ quotes: true })] }).nav.map((link) => link.href)).toEqual(["/quote", "/contact"]);
  });
});

describe("createEnquiry", () => {
  it("keeps a message with a way to reply", async () => {
    expect(await createEnquiry(tueely, "message", message())).toMatchObject({ ok: true, enquiry: { kind: "message", email: "priya@example.com", phone: null, status: "new" } });
  });

  it.each([
    [{ name: "P" }, "name"],
    [{ email: "", phone: "" }, "phone"],
    [{ phone: "12" }, "phone"],
    [{ email: "priya@" }, "email"],
    [{ message: " " }, "message"],
  ])("explains what's wrong with %j", async (change, field) => {
    expect(await createEnquiry(tueely, "message", message(change))).toMatchObject({ ok: false, field });
  });

  it("keeps a quote's date and number of people, both optional", async () => {
    expect(await createEnquiry(tueely, "quote", message({ date: "", guests: "" }))).toMatchObject({ ok: true, enquiry: { kind: "quote", eventDate: null, guests: null } });
    expect(await createEnquiry(tueely, "quote", message({ guests: "lots" }))).toMatchObject({ ok: false, field: "guests" });
    expect(await createEnquiry(tueely, "quote", message({ date: "2001-01-01" }))).toMatchObject({ ok: false, field: "date" });
    expect((await createEnquiry(tueely, "quote", message({ guests: "80" }))).ok).toBe(true);
  });

  it("stops when the owner switches messages off", async () => {
    await tueely.settings.set("enquiries.open", false);
    expect(await createEnquiry(tueely, "message", message())).toMatchObject({ ok: false, problem: { key: "enquiries.problem.closed" } });
  });
});

describe("answering", () => {
  it("moves a message on once", async () => {
    const result = await createEnquiry(tueely, "message", message());
    if (!result.ok) throw new Error(result.problem.key);
    expect(await setEnquiryStatus(db, result.enquiry.id, "new", "replied")).toBe(true);
    expect(await setEnquiryStatus(db, result.enquiry.id, "new", "closed")).toBe(false);
    expect((await listEnquiries(db, "replied")).map((enquiry) => enquiry.id)).toEqual([result.enquiry.id]);
    expect(await listEnquiries(db, "new")).toEqual([]);
  });
});

describe("the contact page", () => {
  const routes = [{ id: "contact", path: "/contact", loader, action, Component: ContactPage }];

  it("shows the business's details and the form", async () => {
    const page = await renderPage(context, routes, "https://demo.example/contact");
    if (page instanceof Response) throw new Error("expected a page");
    expect(page.html).toContain("hello@demo.example");
    expect(page.html).toContain('name="message"');
    expect(page.html).toContain('name="website"');
  });

  it("takes a message, and thanks a bot without keeping it", async () => {
    const send = (fields: Record<string, string>) => renderPage(context, routes, "https://demo.example/contact", { method: "POST", body: new URLSearchParams(fields) });
    const sent = await send({ name: "Priya", email: "priya@example.com", phone: "", message: "Hello" });
    expect(sent instanceof Response ? null : sent.actionData).toMatchObject({ ok: true, message: expect.stringContaining("Thanks, Priya") });
    await send({ name: "Bot", email: "bot@example.com", phone: "", message: "Buy", website: "x" });
    expect(rows(sqlite, "SELECT name FROM enquiries_messages")).toEqual([{ name: "Priya" }]);
  });
});

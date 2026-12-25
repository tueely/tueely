import type { DatabaseSync } from "node:sqlite";
import { createElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { tueelyContext } from "../../server/context.js";
import { rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { enquiries } from "../enquiries/index.js";
import { helpFrame } from "./help.js";
import { website } from "./index.js";
import * as faqs from "./routes/admin-faqs.js";
import * as help from "./routes/help.js";
import { saveFaq } from "./server.js";

const config = { site: { name: "Riverside School", timezone: "America/Toronto", url: "https://demo.example" }, modules: [enquiries(), website()] };
let db: Database;
let sqlite: DatabaseSync;
beforeEach(() => {
  ({ db, sqlite } = testDatabase("enquiries", "website"));
});

const ask = (question: string, more: Partial<Parameters<typeof saveFaq>[2]> = {}) => saveFaq(db, null, { question, answer: "Yes.", topic: "", isVisible: true, isFeatured: false, ...more });
const site = async (on: unknown = { on: true }) => {
  const made = testContext(config, { db });
  await made.tueely.settings.set("website.help", on);
  return made;
};

describe("the help button", () => {
  it("isn't there until the owner switches it on", async () => {
    await ask("Can beginners join?");
    expect(await helpFrame(testContext(config, { db }).context)).toBeNull();
    const { context } = await site({ on: true, note: "  We answer within a day.  " });
    expect(await helpFrame(context)).toEqual({ href: "/api/help", questions: "/faq", contact: "/contact", note: "We answer within a day." });
  });

  it("offers what there is, and isn't there with nothing behind it", async () => {
    const { context, tueely } = await site();
    expect(await helpFrame(context)).toMatchObject({ questions: null, contact: "/contact" });
    await tueely.settings.set("enquiries.open", false);
    expect(await helpFrame(context)).toBeNull();
    await ask("Can beginners join?");
    expect(await helpFrame(context)).toMatchObject({ questions: "/faq", contact: null });
    await tueely.settings.set("enquiries.open", true);
    context.set(tueelyContext, { ...tueely, site: tueely.site.without(["enquiries"]) });
    expect(await helpFrame(context)).toMatchObject({ questions: "/faq", contact: null });
  });

  it("gives the questions people can see, the ones for the home page first", async () => {
    await ask("Is there parking?");
    await ask("Can beginners join?", { isFeatured: true, answer: "Yes. [Write to us](/contact)." });
    await ask("Not ready", { isVisible: false });
    const { context, tueely } = await site();
    const list = async () => ((await (await help.loader({ context, request: new Request("https://demo.example/api/help"), params: {} } as never)).json()) as { questions: { question: string; answer: string }[] }).questions;
    expect((await list()).map((entry) => entry.question)).toEqual(["Can beginners join?", "Is there parking?"]);
    // A link to a feature that's off is only words.
    context.set(tueelyContext, { ...tueely, site: tueely.site.without(["enquiries"]) });
    expect((await list())[0]!.answer).toBe("Yes. Write to us.");
  });
});

describe("a message from the help button", () => {
  const send = async (context: unknown, fields: Record<string, string>) =>
    (await help.action({ context, request: new Request("https://demo.example/api/help", { method: "POST", body: new URLSearchParams(fields) }), params: {} } as never)).json();
  const message = { name: "Ada", reach: "ada@example.com", message: "Do you teach the oboe?" };
  const kept = () => rows<{ name: string; phone: string | null; email: string | null; message: string }>(sqlite, "SELECT name, phone, email, message FROM enquiries_messages ORDER BY created_at");

  it("goes where the contact form's do, with what it's about", async () => {
    const { context } = await site();
    expect(await send(context, { ...message, about: "Can beginners join?" })).toEqual({ ok: true, message: "Thanks, Ada. We’ve got your message and we’ll get back to you soon." });
    expect(await send(context, { ...message, reach: "(416) 555-0123" })).toMatchObject({ ok: true });
    expect(kept()).toEqual([
      { name: "Ada", phone: null, email: "ada@example.com", message: "About: Can beginners join?\n\nDo you teach the oboe?" },
      { name: "Ada", phone: "+14165550123", email: null, message: "Do you teach the oboe?" },
    ]);
  });

  it("is told what's wrong by the box it's in", async () => {
    const { context } = await site();
    expect(await send(context, { ...message, reach: "ada@" })).toMatchObject({ ok: false, field: "reach", message: "That email address doesn’t look right." });
    expect(await send(context, { ...message, reach: "12" })).toMatchObject({ ok: false, field: "reach" });
    expect(await send(context, { ...message, message: " ", about: "Can beginners join?" })).toMatchObject({ ok: false, field: "message" });
    expect(kept()).toEqual([]);
  });

  it("isn't taken when the business takes none", async () => {
    const { context, tueely } = await site();
    await tueely.settings.set("enquiries.open", false);
    expect(await send(context, message)).toMatchObject({ ok: false });
    expect(kept()).toEqual([]);
  });
});

it("is switched on with the questions, in the admin", async () => {
  const owner = await signedIn(config, db, { id: "owner", name: "Owner", role: "owner" });
  const routes = [{ id: "website.adminFaqs", path: "/admin/website/questions", loader: faqs.loader, action: faqs.action, element: createElement(faqs.default) }] as unknown as AgnosticDataRouteObjectish[];
  expect(await owner.send(routes, "/admin/website/questions", { intent: "help", on: "1", note: "We answer within a day." })).toMatchObject({ status: 200 });
  expect(await helpFrame(testContext(config, { db }).context)).toMatchObject({ note: "We answer within a day." });
});

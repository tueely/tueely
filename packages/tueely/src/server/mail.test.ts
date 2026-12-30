import { describe, expect, it, vi } from "vitest";
import { defineConfig, isEmailAddress, mailHtml, mailText, readMailChoices, LOOKS } from "../core/index.js";
import { createModules, FEATURE_NAMES } from "../features/index.js";
import { rows, signedIn, testContext, testDatabase } from "../testing/index.js";
import { enquiryAction } from "../modules/enquiries/page.js";
import { setBookingStatus } from "../modules/bookings/server.js";
import * as bookingsInbox from "../modules/bookings/routes/admin-bookings.js";
import * as mailPage from "../admin/routes/mail.js";
import { listMail, sendMail, type OutgoingMail } from "./mail.js";

const config = defineConfig({
  site: { name: "Example School", locale: "en-CA", contact: { phone: "+1 416 555 0100", email: "hello@example.com" } },
  mail: { from: "noreply@example.com" },
  admin: true,
  modules: createModules(FEATURE_NAMES),
});

/** The EMAIL binding, keeping what it's given. */
function outbox(fail?: (mail: OutgoingMail) => unknown) {
  const sent: OutgoingMail[] = [];
  return { sent, send: async (mail: OutgoingMail) => (fail ? Promise.reject(fail(mail)) : void sent.push(mail)) };
}

function setUp(EMAIL: unknown, given = config, env: Record<string, unknown> = {}) {
  const { db, sqlite } = testDatabase(...FEATURE_NAMES);
  const { context, tueely, waited } = testContext(given, { db, env: { EMAIL, ...env } });
  return { db, sqlite, context, tueely, done: async () => void (await Promise.all(waited)) };
}

const write = (fields: Record<string, string>) => new Request("https://demo.example/contact", { method: "POST", body: new URLSearchParams(fields) });
const message = { name: "Sam Lee", phone: "", email: "sam@example.com", message: "Do you teach <b>adults</b>?" };

describe("email", () => {
  it("tells the business when a message comes in, and a reply reaches whoever wrote it", async () => {
    const EMAIL = outbox();
    const { context, db, done } = setUp(EMAIL);
    expect(await enquiryAction(context, write(message), "message")).toMatchObject({ ok: true });
    await done();
    // Automatic replies are for the owner to switch on.
    expect(EMAIL.sent).toHaveLength(1);
    expect(EMAIL.sent[0]).toMatchObject({ from: { email: "noreply@example.com", name: "Example School" }, to: "hello@example.com", subject: "New message from Sam Lee", replyTo: "sam@example.com" });
    expect(EMAIL.sent[0]!.text).toContain("> Do you teach <b>adults</b>?");
    expect(EMAIL.sent[0]!.html).toContain("Do you teach &lt;b&gt;adults&lt;/b&gt;?");
    expect(await listMail(db)).toMatchObject([{ mail: "enquiries.received", recipients: "hello@example.com", problem: null }]);
  });

  it("answers people in the owner's words once that's on, without repeating theirs", async () => {
    const EMAIL = outbox();
    const { context, tueely, done } = setUp(EMAIL);
    await tueely.settings.set("core.mail", { to: ["office@example.com", "head@example.com"], on: { "enquiries.reply": true }, texts: { "enquiries.reply": "We answer on weekdays." } });
    await enquiryAction(context, write(message), "message");
    await done();
    const [notice, reply] = EMAIL.sent.sort((a) => (a.to === "sam@example.com" ? 1 : -1));
    expect(notice!.to).toEqual(["office@example.com", "head@example.com"]);
    expect(reply).toMatchObject({ to: "sam@example.com", replyTo: "hello@example.com", subject: "We’ve got your message" });
    expect(reply!.text).toContain("Hello Sam,\n\nWe answer on weekdays.");
    expect(reply!.text).toContain("+1 416 555 0100");
    expect(reply!.text).not.toContain("adults");
  });

  it("never greets anyone by something that isn't plainly a name, and stops answering one address over and over", async () => {
    const EMAIL = outbox();
    const { tueely, done } = setUp(EMAIL);
    await tueely.settings.set("core.mail", { on: { "enquiries.reply": true } });
    sendMail(tueely, "enquiries.reply", { to: "sam@example.com", name: "https://buy.example cheap" });
    await done();
    expect(EMAIL.sent[0]!.html).not.toContain("buy.example");
    for (let again = 0; again < 8; again++) {
      sendMail(tueely, "enquiries.reply", { to: "sam@example.com" });
      await done();
    }
    expect(EMAIL.sent).toHaveLength(5);
  });

  it("still sends a notice when nobody could be answered at what was typed", async () => {
    const EMAIL = outbox();
    const { tueely, done } = setUp(EMAIL);
    sendMail(tueely, "enquiries.received", { values: { name: "Sam" }, replyTo: "sam@example.com, or call", quote: "Hello" });
    sendMail(tueely, "enquiries.received", { values: { name: "Kay" }, to: ["not an address"], replyTo: "kay@example.com", quote: "Hello" });
    await done();
    expect(EMAIL.sent.map(({ to, replyTo }) => ({ to, replyTo }))).toEqual([
      { to: "hello@example.com", replyTo: undefined },
      { to: "hello@example.com", replyTo: "kay@example.com" },
    ]);
    expect(EMAIL.sent[0]!.text).not.toContain("or call");
  });

  it("keeps the message and says why when an email can't be sent", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { context, db, sqlite, done } = setUp(outbox(() => Object.assign(new Error("Not verified"), { code: "E_RECIPIENT_NOT_ALLOWED" })));
    expect(await enquiryAction(context, write(message), "message")).toMatchObject({ ok: true });
    await done();
    expect(rows(sqlite, "SELECT name FROM enquiries_messages")).toEqual([{ name: "Sam Lee" }]);
    expect(await listMail(db)).toMatchObject([{ problem: "E_RECIPIENT_NOT_ALLOWED" }]);
    errors.mockRestore();
  });

  it("sends nothing on a site that doesn't ask for it, or has nothing to send with", async () => {
    const EMAIL = outbox();
    const { mail: _, ...without } = config;
    for (const { context, db, done } of [setUp(EMAIL, without), setUp(undefined)]) {
      await enquiryAction(context, write(message), "message");
      await done();
      expect(await listMail(db)).toEqual([]);
    }
    expect(EMAIL.sent).toEqual([]);
  });

  it("only reaches people who sign in to the test site, from there", async () => {
    const EMAIL = outbox();
    const { context, tueely, db, sqlite, done } = setUp(EMAIL, config, { SITE_ENV: "dev" });
    const add = (id: string, email: string, googleId: string | null) => sqlite.prepare("INSERT INTO core_staff (id, name, email, role, google_id) VALUES (?, ?, ?, 'owner', ?)").run(id, id, email, googleId);
    add("ana", "ana@example.com", "g-1");
    // On the team, and never signed in there.
    add("ben", "ben@example.com", null);
    await tueely.settings.set("core.mail", { to: ["Ana@example.com", "ben@example.com", "hello@example.com"], on: { "enquiries.reply": true } });
    await enquiryAction(context, write(message), "message");
    await done();
    expect(EMAIL.sent.map((mail) => mail.to)).toEqual(["Ana@example.com"]);
    expect((await listMail(db)).map(({ mail, recipients, problem }) => [mail, recipients, problem]).sort()).toEqual([
      ["enquiries.received", "Ana@example.com", null],
      ["enquiries.reply", "sam@example.com", "E_TEST_SITE"],
    ]);
  });

  it("goes through another service when the site gives one", async () => {
    const other = outbox();
    const { tueely, done } = setUp(undefined);
    sendMail({ ...tueely, mailer: other }, "reviews.received", { values: { name: "Sam" } });
    await done();
    expect(other.sent).toMatchObject([{ subject: "Sam wrote a review" }]);
  });

  it("tells someone their booking is confirmed, when the owner wants that", async () => {
    const EMAIL = outbox();
    const { db, sqlite } = testDatabase(...FEATURE_NAMES);
    sqlite.prepare("INSERT INTO bookings_requests (id, name, phone, email, party_size, date, time, starts_at) VALUES ('b1', 'Sam Lee', '+14165550101', 'sam@example.com', 2, '2027-01-08', '18:30', '2027-01-08T23:30:00.000Z')").run();
    const { tueely, waited } = testContext(config, { db, env: { EMAIL } });
    await tueely.settings.set("core.mail", { on: { "bookings.confirmed": true } });
    const { mailAnswer } = await import("../modules/bookings/mail.js");
    const { getBooking } = await import("../modules/bookings/server.js");
    await setBookingStatus(db, "b1", "new", "confirmed");
    mailAnswer(tueely, (await getBooking(db, "b1"))!, "confirmed");
    await Promise.all(waited);
    expect(EMAIL.sent[0]).toMatchObject({ to: "sam@example.com" });
    expect(EMAIL.sent[0]!.subject).toMatch(/^You’re booked in for .*January 8/);
    // The diary says so, instead of that nobody's told.
    const boss = await signedIn(config, db, { id: "boss", name: "Alex Kim", role: "manager" });
    const page = await boss.open([{ id: "page", path: "/admin/bookings", loader: bookingsInbox.loader, Component: bookingsInbox.default }], "/admin/bookings");
    if (page instanceof Response) throw new Error("no page");
    // This one has no EMAIL binding, so nobody is.
    expect(page.html).toContain("Nobody is told automatically.");
  });
});

describe("the Email page", () => {
  const routes = [{ id: "page", path: "/admin/email", loader: mailPage.loader, action: mailPage.action, Component: mailPage.default }];

  it("keeps where notices go, what's sent and the owner's words", async () => {
    const { db } = testDatabase(...FEATURE_NAMES);
    const boss = await signedIn(config, db, { id: "boss", name: "Alex Kim", role: "manager" });
    const wrong = await boss.send(routes, "/admin/email", { to: "office@example.com, nope" });
    expect((wrong as { actionData: unknown }).actionData).toEqual({ ok: false, message: '"nope" isn’t an email address.' });
    await boss.send(routes, "/admin/email", { to: "Office@example.com", "on:enquiries.reply": "1", "text:enquiries.reply": "We answer on weekdays.", "on:ordering.received": "1", "text:bookings.reply": "" });
    const stored = readMailChoices(await testContext(config, { db }).tueely.settings.get("core.mail"));
    expect(stored.to).toEqual(["office@example.com"]);
    expect(stored.on).toMatchObject({ "enquiries.reply": true, "enquiries.received": false });
    // What's as it was isn't written down.
    expect(stored.on).not.toHaveProperty(["ordering.received"]);
    expect(stored.texts).toEqual({ "enquiries.reply": "We answer on weekdays." });
    const page = await boss.open(routes, "/admin/email");
    expect((page as { html: string }).html).toContain("We answer on weekdays.");
  });

  it("isn't there on a site that sends no email", () => {
    const { mail: _, ...without } = config;
    expect(testContext(without).tueely.site.hasRoute("core.mail")).toBe(false);
    expect(testContext(config).tueely.site.adminNav.map((link) => link.route)).toContain("core.mail");
    expect(() => testContext({ ...config, mail: { from: "nobody" } })).toThrow("mail.from must be one email address");
  });
});

it("knows one email address from anything else", () => {
  for (const good of ["sam@example.com", "sam.lee+school@mail.example.co.uk", "o'brien@example.com", "łucja@example.com"]) expect(isEmailAddress(good), good).toBe(true);
  for (const bad of ["", "sam", "sam@example", "sam@example.c", "a@b@example.com", "sam@example.com, kay@example.com", "Sam <sam@example.com>", "sam lee@example.com", `${"a".repeat(250)}@example.com`]) expect(isEmailAddress(bad), bad).toBe(false);
});

describe("what an email looks like", () => {
  const content = { title: "New message", rows: [{ label: "Phone", value: "+1 416 555 0100" }], quote: "Two\nlines", button: { href: "https://example.com/admin?a=1&b=2", label: "Open it" }, foot: ["Sent by the website"] };

  it("reads well without any styling", () => {
    expect(mailText(content)).toBe("New message\n\nPhone: +1 416 555 0100\n\n> Two\n> lines\n\nOpen it: https://example.com/admin?a=1&b=2\n\n--\nSent by the website\n");
  });

  it("can't be broken by what people write", () => {
    const html = mailHtml({ ...content, title: '"><script>', quote: "<img src=x>" }, { name: "A & B", locale: "en-CA", palette: LOOKS.harbour });
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain("A &amp; B");
    expect(html).toContain('href="https://example.com/admin?a=1&amp;b=2"');
  });
});

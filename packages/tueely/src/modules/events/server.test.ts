import type { DatabaseSync } from "node:sqlite";
import type { LoaderFunctionArgs } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { events } from "./index.js";
import * as guestFile from "./routes/admin-export.js";
import * as eventPage from "./routes/event-page.js";
import {
  copyEvent,
  deleteEvent,
  eventCalendar,
  eventCard,
  eventPrice,
  eventStructuredData,
  eventTime,
  getEvent,
  getEventPage,
  isOver,
  listEvents,
  listGuests,
  placesLeft,
  saveEvent,
  setEventStatus,
  setGuestStatus,
  signUp,
  type BusinessEvent,
  type EventInput,
  type SignupInput,
} from "./server.js";

const TZ = "America/Toronto";
const config = {
  site: { name: "Demo Kitchen", timezone: TZ, url: "https://demo.example", contact: { address: { street: "1 Example St", city: "Toronto", region: "ON", postalCode: "M5V 0A1", country: "CA" } } },
  modules: [events()],
};
// Tuesday 22 December 2026, 12:00 in Toronto.
const NOW = Date.parse("2026-12-22T17:00:00.000Z");

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, sqlite } = testDatabase("events"));
  ({ tueely } = testContext(config, { db }));
});
afterEach(() => vi.useRealTimers());

const details = (overrides: Partial<EventInput> = {}): EventInput => ({
  title: "Pizza class",
  summary: "Stretch, top and bake your own.",
  body: "",
  imageUrl: null,
  imageAlt: "",
  date: "2027-01-09",
  starts: "10:00",
  ends: "13:00",
  place: "",
  priceMinor: 6500,
  priceNote: "with lunch",
  signup: "here",
  signupUrl: "",
  capacity: 6,
  maxParty: 4,
  ...overrides,
});

async function add(overrides: Partial<EventInput> = {}, status: BusinessEvent["status"] = "published"): Promise<BusinessEvent> {
  const saved = await saveEvent(db, null, details(overrides), TZ);
  if (!saved.ok) throw new Error(saved.problem);
  await setEventStatus(db, saved.id, status);
  return (await getEvent(db, saved.id))!;
}

const someone = (overrides: Partial<SignupInput> = {}): SignupInput => ({ name: "Sam Okoro", email: "sam@example.com", phone: "", party: "2", notes: "", ...overrides });

describe("saving an event", () => {
  it("keeps its time on the business's clock, and an end after midnight on the next day", async () => {
    expect(await add()).toMatchObject({ slug: "pizza-class", startsAt: "2027-01-09T15:00:00.000Z", endsAt: "2027-01-09T18:00:00.000Z" });
    expect(await add({ starts: "21:00", ends: "01:00" })).toMatchObject({ slug: "pizza-class-2", startsAt: "2027-01-10T02:00:00.000Z", endsAt: "2027-01-10T06:00:00.000Z" });
  });

  it("says what's missing", async () => {
    expect(await saveEvent(db, null, details({ title: " " }), TZ)).toEqual({ ok: false, problem: "title" });
    expect(await saveEvent(db, null, details({ date: "2027-02-30" }), TZ)).toEqual({ ok: false, problem: "when" });
    expect(await saveEvent(db, null, details({ ends: "late" }), TZ)).toEqual({ ok: false, problem: "when" });
    expect(await saveEvent(db, null, details({ signup: "link", signupUrl: "javascript:alert(1)" }), TZ)).toEqual({ ok: false, problem: "url" });
    expect(await saveEvent(db, "gone", details(), TZ)).toEqual({ ok: false, problem: "notFound" });
  });

  it("repeats a week later at the same time on the clock, as a draft", async () => {
    // The clocks go forward on 14 March 2027.
    const event = await add({ date: "2027-03-12" });
    const copy = await getEvent(db, await copyEvent(db, event, TZ));
    expect(copy).toMatchObject({ status: "draft", slug: "pizza-class-2", startsAt: "2027-03-19T14:00:00.000Z", coming: 0 });
    expect(eventTime(tueely.site, copy!)).toBe(eventTime(tueely.site, event));
  });
});

describe("what's on", () => {
  it("lists what's to come soonest first, and what's over apart", async () => {
    await add({ title: "Later", date: "2027-02-01" });
    await add({ title: "Sooner", date: "2027-01-02" });
    await add({ title: "Off", date: "2027-01-03" }, "cancelled");
    await add({ title: "Not yet", date: "2027-01-04" }, "draft");
    await add({ title: "Last week", date: "2026-12-15" });
    // On since 11, with no end given: still on.
    await add({ title: "Now", date: "2026-12-22", starts: "11:00", ends: "" });
    expect((await listEvents(db, "upcoming")).map((event) => event.title)).toEqual(["Now", "Sooner", "Off", "Later"]);
    expect((await listEvents(db, "past")).map((event) => event.title)).toEqual(["Last week"]);
    expect((await listEvents(db, "draft")).map((event) => event.title)).toEqual(["Not yet"]);
    expect(await getEventPage(db, "not-yet")).toBeNull();
  });

  it("is over when it ends, or three hours after it began", () => {
    expect(isOver({ startsAt: new Date(NOW - 7_200_000).toISOString(), endsAt: null })).toBe(false);
    expect(isOver({ startsAt: new Date(NOW - 10_800_000).toISOString(), endsAt: null })).toBe(true);
    expect(isOver({ startsAt: new Date(NOW - 60_000).toISOString(), endsAt: new Date(NOW).toISOString() })).toBe(true);
  });

  it("says the price and the places in words", async () => {
    const event = await add({ capacity: 2 });
    expect(eventPrice(tueely.site, event)).toBe("$65 each, with lunch");
    expect(eventPrice(tueely.site, { priceMinor: null, priceNote: "" })).toBe("Free");
    expect(eventCard(tueely.site, event).note).toMatch(/2/);
    await signUp(db, tueely.site, event, someone());
    expect(eventCard(tueely.site, (await getEvent(db, event.id))!)).not.toEqual(eventCard(tueely.site, event));
  });
});

describe("signing up", () => {
  it("fills the places there are, and not one more", async () => {
    const event = await add({ capacity: 5 });
    expect(await signUp(db, tueely.site, event, someone({ party: "4" }))).toEqual({ ok: true, name: "Sam Okoro", party: 4 });
    expect(await signUp(db, tueely.site, event, someone({ name: "Ada Bell", party: "2" }))).toEqual({ ok: false, problem: "full", field: "party" });
    expect(await signUp(db, tueely.site, event, someone({ name: "Ada Bell", party: "1" }))).toMatchObject({ ok: true });
    expect(placesLeft((await getEvent(db, event.id))!)).toBe(0);
  });

  it("gives the last place to one person when two ask at once", async () => {
    const event = await add({ capacity: 1 });
    const results = await Promise.all(["Sam", "Ada", "Noor"].map((name) => signUp(db, tueely.site, event, someone({ name, party: "1" }))));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("says what's wrong with the form", async () => {
    const event = await add();
    const problem = async (overrides: Partial<SignupInput>) => {
      const result = await signUp(db, tueely.site, event, someone(overrides));
      return result.ok ? null : result.problem;
    };
    expect(await problem({ name: "S" })).toBe("name");
    expect(await problem({ email: "sam" })).toBe("email");
    expect(await problem({ email: "" })).toBe("email");
    expect(await problem({ phone: "12" })).toBe("phone");
    for (const party of ["0", "5", "-1", "two", "1.5"]) expect(await problem({ party })).toBe("party");
    expect(await listGuests(db, event.id)).toEqual([]);
  });

  it("closes when it's cancelled, over or sold somewhere else, but staff can still add someone at the door", async () => {
    const closed = { ok: false, problem: "closed", field: null };
    expect(await signUp(db, tueely.site, await add({}, "cancelled"), someone())).toEqual(closed);
    expect(await signUp(db, tueely.site, await add({ signup: "link", signupUrl: "https://tickets.example" }), someone())).toEqual(closed);
    const over = await add({ date: "2026-12-21" });
    expect(await signUp(db, tueely.site, over, someone())).toEqual(closed);
    expect(await signUp(db, tueely.site, over, someone({ email: "", party: "5" }), { byStaff: true })).toMatchObject({ ok: true, party: 5 });
  });

  it("gives a cancelled guest's place away, and lets them back only while there's room", async () => {
    const event = await add({ capacity: 2 });
    await signUp(db, tueely.site, event, someone());
    const [sam] = await listGuests(db, event.id);
    expect(await setGuestStatus(db, event.id, sam!.id, "cancelled")).toBe(true);
    expect(placesLeft((await getEvent(db, event.id))!)).toBe(2);
    await signUp(db, tueely.site, event, someone({ name: "Ada Bell" }));
    expect(await setGuestStatus(db, event.id, sam!.id, "going")).toBe(false);
    expect(await setGuestStatus(db, "another", sam!.id, "cancelled")).toBe(false);
    expect((await listGuests(db, event.id)).map((guest) => [guest.name, guest.status])).toEqual([["Ada Bell", "going"], ["Sam Okoro", "cancelled"]]);
  });

  it("forgets the guests of a deleted event", async () => {
    const event = await add();
    await signUp(db, tueely.site, event, someone());
    await deleteEvent(db, event.id);
    expect(rows(sqlite, "SELECT id FROM events_guests")).toEqual([]);
  });
});

describe("for calendars and search engines", () => {
  it("writes a calendar file any calendar can read", async () => {
    const event = await add({ title: "Pizza, pasta; salad", summary: "A long evening with more food than anyone needs, and stories about where all of it came from." });
    const file = eventCalendar(tueely.site, "https://demo.example", event);
    expect(file).toContain("SUMMARY:Pizza\\, pasta\\; salad\r\n");
    expect(file).toContain("DTSTART:20270109T150000Z\r\n");
    expect(file).toContain(`UID:${event.id}@demo.example\r\n`);
    expect(file.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(eventCalendar(tueely.site, "", { ...event, status: "cancelled" })).toContain("STATUS:CANCELLED");
  });

  it("tells search engines when it's off or full", async () => {
    const event = await add({ capacity: 2 });
    expect(eventStructuredData(tueely.site, "https://demo.example", event)).toMatchObject({
      eventStatus: "https://schema.org/EventScheduled",
      offers: { price: "65.00", availability: "https://schema.org/InStock" },
      location: { name: "Demo Kitchen" },
    });
    expect(eventStructuredData(tueely.site, "https://demo.example", { ...event, status: "cancelled", coming: 2 })).toMatchObject({
      eventStatus: "https://schema.org/EventCancelled",
      offers: { availability: "https://schema.org/SoldOut" },
    });
  });
});

describe("the pages", () => {
  const routes = [{ id: "event", path: "/events/:event", loader: eventPage.loader, action: eventPage.action, Component: eventPage.default }];
  const send = (fields: Record<string, string>) => {
    const { context } = testContext(config, { db });
    return renderPage(context, routes, "https://demo.example/events/pizza-class", { method: "POST", body: new URLSearchParams(fields), headers: { Origin: "https://demo.example", "CF-Connecting-IP": "192.0.2.1" } });
  };

  it("takes a sign-up, and pretends to for a robot", async () => {
    const event = await add();
    expect(await send({ name: "Sam Okoro", email: "sam@example.com", party: "2" })).toMatchObject({ actionData: { ok: true } });
    expect(await send({ name: "Robot", email: "r@example.com", party: "1", website: "https://spam.example" })).toMatchObject({ actionData: { ok: true } });
    expect((await listGuests(db, event.id)).map((guest) => guest.name)).toEqual(["Sam Okoro"]);
  });

  it("gives the guest list only to those who may see it, safe to open in a spreadsheet", async () => {
    const event = await add();
    await signUp(db, tueely.site, event, someone({ name: "=HYPERLINK(1)" }));
    const open = async (person: Parameters<typeof signedIn>[2]) => {
      const { context } = await signedIn(config, db, person);
      const cookie = (await signedIn(config, db, person)).cookie;
      return guestFile.loader({ context, params: { id: event.id }, request: new Request(`https://demo.example/admin/events/${event.id}/guests.csv`, { headers: { Cookie: cookie } }) } as unknown as LoaderFunctionArgs);
    };
    const file = await (await open({ id: "sasha", name: "Sasha", role: "staff" })).text();
    expect(file).toContain("sam@example.com");
    expect(file).not.toMatch(/(^|,|")=HYPERLINK/m);
    await expect(open({ id: "wren", name: "Wren", role: "writer" })).rejects.toMatchObject({ status: 403 });
  });
});

import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseDayHours, zonedTime } from "../../core/index.js";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, testContext, testDatabase } from "../../testing/index.js";
import { bookings } from "./index.js";
import BookingPage, { action, loader } from "./routes/book.js";
import { bookingCalendar, bookingSettings, bookingTimes, createBooking, listBookings, setBookingStatus, todaysBookings, type BookingInput } from "./server.js";

const TZ = "America/Toronto";
const config = {
  site: { name: "Demo Kitchen", timezone: TZ, hours: { mon: "closed", tue: "11:00-22:00", wed: "11:00-22:00", thu: "11:00-22:00", fri: "11:00-23:30", sat: "11:00-23:30", sun: "11:00-21:00" } },
  modules: [bookings()],
};
// Tuesday 22 December 2026, 12:00 in Toronto.
const NOW = zonedTime("2026-12-22", 12 * 60, TZ);
const settings = { slotMinutes: 15, lastMinutes: 60, noticeMinutes: 30 };

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;
let context: ReturnType<typeof testContext>["context"];

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, sqlite } = testDatabase("bookings"));
  ({ tueely, context } = testContext(config, { db }));
});
afterEach(() => vi.useRealTimers());

const input = (overrides: Partial<BookingInput> = {}): BookingInput => ({
  name: "Priya Shah",
  phone: "(416) 555-0123",
  email: "",
  party: "4",
  date: "2026-12-23",
  time: String(19 * 60 + 30),
  notes: "A high chair, please",
  ...overrides,
});

describe("bookingTimes", () => {
  it("offers every slot from opening to an hour before closing", () => {
    const times = bookingTimes(parseDayHours("11:00-22:00", "test"), "2026-12-23", TZ, settings, NOW);
    expect(times[0]).toBe(11 * 60);
    expect(times.at(-1)).toBe(21 * 60);
    expect(times).toHaveLength(41);
  });

  it("leaves out times too soon to book today", () => {
    const times = bookingTimes(parseDayHours("11:00-22:00", "test"), "2026-12-22", TZ, settings, NOW);
    expect(times[0]).toBe(12 * 60 + 30);
  });

  it("goes past midnight for a late night", () => {
    const times = bookingTimes(parseDayHours("18:00-02:00", "test"), "2026-12-23", TZ, settings, NOW);
    expect(times.at(-1)).toBe(25 * 60);
  });
});

describe("bookingCalendar", () => {
  it("lists only the days with times left, sharing lists of times", async () => {
    const calendar = bookingCalendar(tueely.site, tueely.site.openingHours!, [], { ...(await bookingSettings(tueely)), daysAhead: 7 }, NOW);
    expect(calendar.days.map((day) => day.date)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(calendar.days.slice(0, 2).map((day) => day.label)).toEqual(["Today", "Tomorrow"]);
    // Wednesday and Thursday have the same hours, so the same list.
    expect(calendar.days[1]!.times).toBe(calendar.days[2]!.times);
    expect(calendar.times[calendar.days[1]!.times]![0]).toEqual({ value: 660, label: "11:00\u00a0a.m." });
  });
});

describe("createBooking", () => {
  it("keeps a request with the time on the business's clock", async () => {
    const result = await createBooking(tueely, input());
    expect(result).toMatchObject({ ok: true, booking: { name: "Priya Shah", phone: "+14165550123", partySize: 4, date: "2026-12-23", time: "19:30", status: "new", notes: "A high chair, please" } });
    expect(result.ok && result.booking.startsAt).toBe(new Date(zonedTime("2026-12-23", 19 * 60 + 30, TZ)).toISOString());
  });

  it("keeps a slot after midnight as the next day's", async () => {
    sqlite.prepare("INSERT INTO core_settings (key, value) VALUES ('core.hours', ?)").run(JSON.stringify({ wed: "18:00-02:00" }));
    const result = await createBooking(tueely, input({ time: String(24 * 60 + 30) }));
    expect(result).toMatchObject({ ok: true, booking: { date: "2026-12-24", time: "00:30" } });
  });

  it.each([
    [{ name: "P" }, "name"],
    [{ phone: "555" }, "phone"],
    [{ email: "not an email" }, "email"],
    [{ party: "0" }, "party"],
    [{ party: "21" }, "party"],
    [{ date: "2026-12-21" }, "date"],
    [{ date: "2027-06-01" }, "date"],
    [{ date: "2026-12-28" }, "date"],
    [{ time: String(21 * 60 + 30) }, "time"],
    [{ time: "lunch" }, "time"],
  ])("explains what's wrong with %j", async (change, field) => {
    expect(await createBooking(tueely, input(change))).toMatchObject({ ok: false, field });
  });

  it("follows a day the owner closed, and the switch to stop taking requests", async () => {
    await tueely.settings.set("core.specialHours", [{ date: "2026-12-24", hours: "closed", note: "Staff training" }]);
    expect(await createBooking(tueely, input({ date: "2026-12-24" }))).toMatchObject({ ok: false, problem: { key: "bookings.problem.closedDay" } });
    await tueely.settings.set("bookings.open", false);
    expect(await createBooking(tueely, input())).toMatchObject({ ok: false, problem: { key: "bookings.problem.closed" } });
  });
});

describe("answering requests", () => {
  it("moves a request on once, and lists it where staff look", async () => {
    const result = await createBooking(tueely, input({ date: "2026-12-22", time: String(18 * 60) }));
    if (!result.ok) throw new Error(result.problem.key);
    const { id } = result.booking;
    expect((await listBookings(db, "new", TZ)).map((booking) => booking.id)).toEqual([id]);
    expect(await setBookingStatus(db, id, "new", "confirmed")).toBe(true);
    // A second screen still showing it as new can't change it again.
    expect(await setBookingStatus(db, id, "new", "declined")).toBe(false);
    // Nor jump to a status it can't go to from there.
    expect(await setBookingStatus(db, id, "confirmed", "declined")).toBe(false);
    expect((await listBookings(db, "upcoming", TZ)).map((booking) => booking.status)).toEqual(["confirmed"]);
    expect((await todaysBookings(db, TZ)).map((booking) => booking.time)).toEqual(["18:00"]);
    expect(await listBookings(db, "new", TZ)).toEqual([]);
  });
});

describe("the booking page", () => {
  const routes = [{ id: "book", path: "/book", loader, action, Component: BookingPage }];
  const post = (fields: Record<string, string>, ip = "198.51.100.7") =>
    renderPage(context, routes, "https://demo.example/book", { method: "POST", body: new URLSearchParams(fields), headers: { "CF-Connecting-IP": ip } });
  const fields = { name: "Priya Shah", phone: "416 555 0123", email: "", party: "2", date: "2026-12-23", time: "1140", notes: "" };

  it("offers the days and times, and takes a request", async () => {
    const page = await renderPage(context, routes, "https://demo.example/book");
    if (page instanceof Response) throw new Error("expected a page");
    expect(page.html).toMatch(/<input type="radio"[^>]*name="date"[^>]*value="2026-12-23"/);
    expect(page.html).toMatch(/<input type="radio"[^>]*name="time"[^>]*value="1140"/);
    const sent = await post(fields);
    if (sent instanceof Response) throw new Error("expected a page");
    expect(sent.actionData).toMatchObject({ ok: true, message: expect.stringContaining("2 people on Wednesday, December 23, 7:00\u00a0p.m.") });
    expect(rows(sqlite, "SELECT name, time FROM bookings_requests")).toEqual([{ name: "Priya Shah", time: "19:00" }]);
  });

  it("thanks a bot without keeping what it sent", async () => {
    const sent = await post({ ...fields, website: "http://spam.example" });
    expect(sent instanceof Response ? null : sent.actionData).toMatchObject({ ok: true });
    expect(rows(sqlite, "SELECT id FROM bookings_requests")).toEqual([]);
  });

  it("stops a flood of requests from one place", async () => {
    for (let attempt = 0; attempt < 6; attempt++) await post({ ...fields, name: "" });
    const sent = await post(fields);
    expect(sent instanceof Response ? null : sent.actionData).toMatchObject({ ok: false, message: expect.stringContaining("Please call us") });
  });
});

import { createElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import type { Database } from "../../server/index.js";
import { bookings } from "../bookings/index.js";
import { enquiries } from "../enquiries/index.js";
import { forms } from "../forms/index.js";
import { services } from "./index.js";
import * as adminPage from "./routes/admin-service.js";
import * as listPage from "./routes/services-page.js";
import * as itemPage from "./routes/service-page.js";
import {
  copyService,
  deleteServiceGroup,
  getService,
  getServicePage,
  listServiceGroups,
  listServices,
  moveService,
  saveService,
  saveServiceGroup,
  serviceAction,
  serviceVisit,
  serviceDates,
  serviceDuration,
  serviceFacts,
  servicePrice,
  serviceStatus,
  serviceStructuredData,
  serviceTimes,
  serviceView,
  underHeadings,
  weekOf,
  type Service,
  type ServiceInput,
} from "./server.js";

const site = { name: "Demo Studio", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" };
const { tueely } = testContext({ site, modules: [services(), bookings(), enquiries({ quotes: true })] });
let db: Database;
let sqlite: ReturnType<typeof testDatabase>["sqlite"];
beforeEach(() => {
  ({ db, sqlite } = testDatabase("services"));
});

const details = (overrides: Partial<ServiceInput> = {}): ServiceInput => ({
  groupId: null,
  name: "Colour",
  summary: "",
  body: "",
  imageUrl: null,
  imageAlt: "",
  durationMinutes: 90,
  priceMinor: 8500,
  priceKind: "fixed",
  priceUnit: "",
  priceNote: "",
  prices: [],
  audience: "",
  times: [],
  startsOn: null,
  endsOn: null,
  availability: "",
  buttonHref: "",
  buttonLabel: "",
  isBookable: true,
  isFeatured: false,
  isVisible: true,
  ...overrides,
});
async function add(overrides: Partial<ServiceInput> = {}): Promise<string> {
  const saved = await saveService(db, null, details(overrides));
  if (!saved.ok) throw new Error(saved.problem);
  return saved.id;
}

describe("what a service costs and takes", () => {
  it("says it in words", () => {
    const price = (priceKind: ServiceInput["priceKind"], priceMinor: number | null = 8500, priceUnit: ServiceInput["priceUnit"] = "") => servicePrice(tueely.site, { priceKind, priceMinor, priceUnit });
    expect(price("fixed")).toBe("$85");
    expect(price("from")).toBe("From $85");
    expect(price("fixed", 8550, "hour")).toBe("$85.50 an hour");
    expect(price("from", 7500, "month")).toBe("From $75 a month");
    expect(price("free")).toBe("Free");
    expect(price("ask")).toBe(price("fixed", null));
    expect([null, 45, 60, 120, 90].map((minutes) => serviceDuration(tueely.site, minutes))).toEqual([null, "45 min", "1 hour", "2 hours", "1 h 30 min"]);
  });

  it("asks for a price when nobody wrote one, and drops one that doesn't count", async () => {
    expect(await getService(db, await add({ priceMinor: null }))).toMatchObject({ priceKind: "ask", priceMinor: null });
    expect(await getService(db, await add({ priceKind: "free" }))).toMatchObject({ priceKind: "free", priceMinor: null });
    expect(await saveService(db, null, details({ name: " " }))).toEqual({ ok: false, problem: "name" });
    expect(await saveService(db, "gone", details())).toEqual({ ok: false, problem: "notFound" });
  });
});

describe("what to do about one", () => {
  it("leads to booking it, or to asking for a price", async () => {
    const colour = (await getService(db, await add()))!;
    expect(serviceAction(tueely.site, colour)?.href).toBe("/book?service=colour");
    const wedding = (await getService(db, await add({ name: "Wedding hair", priceKind: "ask" })))!;
    expect(serviceAction(tueely.site, wedding)?.href).toContain("about=Wedding%20hair");
  });

  it("makes do with what the site has", async () => {
    const colour = (await getService(db, await add()))!;
    expect(serviceAction(testContext({ site, modules: [services(), enquiries()] }).tueely.site, colour)?.href).toBe("/contact?about=Colour");
    expect(serviceAction(testContext({ site, modules: [services()] }).tueely.site, colour)).toBeNull();
    expect(serviceFacts(tueely.site, colour)).toEqual(["1 h 30 min", "$85"]);
  });
});

describe("the list", () => {
  it("goes under its headings, in the owner's order, with the rest at the end", async () => {
    await saveServiceGroup(db, null, "Cuts", "");
    await saveServiceGroup(db, null, "Colour", "");
    await saveServiceGroup(db, null, "Nothing here", "");
    const groups = await listServiceGroups(db);
    await add({ name: "Gift voucher" });
    await add({ name: "Balayage", groupId: groups[1]!.id });
    await add({ name: "Dry cut", groupId: groups[0]!.id });
    const fringe = await add({ name: "Fringe", groupId: groups[0]!.id });
    await moveService(db, fringe, -1);
    const names = (await underHeadings(await listServices(db), groups)).map(({ group, services: list }) => [group?.name ?? null, ...list.map((service) => service.name)]);
    expect(names).toEqual([["Cuts", "Fringe", "Dry cut"], ["Colour", "Balayage"], [null, "Gift voucher"]]);
    await deleteServiceGroup(db, groups[0]!.id);
    expect(await getService(db, fringe)).toMatchObject({ groupId: null });
  });

  it("keeps a hidden one off the site", async () => {
    await add({ name: "Old thing", isVisible: false });
    expect(await getServicePage(db, "old-thing")).toBeNull();
    expect(await listServices(db)).toEqual([]);
    expect(await listServices(db, { includeHidden: true })).toHaveLength(1);
  });

  it("tells search engines a price only when it's the price", async () => {
    const fixed = (await getService(db, await add()))!;
    expect(serviceStructuredData(tueely.site, "https://demo.example", fixed)).toMatchObject({ url: "https://demo.example/services/colour", offers: { price: "85.00", priceCurrency: "CAD" } });
    expect(serviceStructuredData(tueely.site, "https://demo.example", { ...fixed, priceKind: "from" })).not.toHaveProperty("offers");
  });
});

/** Locales differ in the spaces around a dash, and so do versions of the same one. */
const plain = (text: string | null) => text?.replace(/\s/g, " ");

describe("one at set times", () => {
  const TIMES: ServiceInput["times"] = [
    { id: "a", days: ["mon", "wed"], starts: "17:00", ends: "18:30", note: "Girls" },
    { id: "b", days: ["sat"], starts: "10:00", ends: "", note: "" },
  ];
  const club = (overrides: Partial<ServiceInput> = {}) => add({ name: "Chess club", audience: " Ages 5 to 12 ", times: TIMES, priceMinor: 7500, priceUnit: "month", ...overrides });
  const get = async (id: string) => (await getService(db, id))!;

  it("keeps what's said about it, and drops what makes no sense", async () => {
    const prices = [{ id: "x", label: "Registration, once a year", minor: 5000, unit: "" as const }, { id: "y", label: " ", minor: 10, unit: "" as const }];
    const saved = await get(await club({ prices, times: [...TIMES, { id: "c", days: [], starts: "", ends: "18:00", note: "" }, { id: "d", days: ["xyz" as "mon", "tue"], starts: "25:00", ends: "26:00", note: "" }], startsOn: "2027-01-12", endsOn: "someday" }));
    expect(saved).toMatchObject({ audience: "Ages 5 to 12", priceKind: "fixed", priceUnit: "month", prices: [prices[0]], startsOn: "2027-01-12", endsOn: null });
    expect(saved.times).toEqual([...TIMES, { id: "d", days: ["tue"], starts: "", ends: "", note: "" }]);
    expect(await saveService(db, saved.id, { ...saved, endsOn: "2027-01-11" })).toEqual({ ok: false, problem: "dates" });
  });

  it("keeps an hour and a person where they were in the table, and reads them from there", async () => {
    const id = await add({ priceUnit: "hour" });
    expect(rows(sqlite, "SELECT price_kind, price_unit FROM services_items")).toEqual([{ price_kind: "hour", price_unit: "" }]);
    expect(await get(id)).toMatchObject({ priceKind: "fixed", priceUnit: "hour" });
    await saveService(db, id, { ...(await get(id)), priceKind: "from" });
    expect(await get(id)).toMatchObject({ priceKind: "from", priceUnit: "hour" });
    // Free is free, whatever was typed beside it.
    await saveService(db, id, { ...(await get(id)), priceKind: "free" });
    expect(await get(id)).toMatchObject({ priceKind: "free", priceMinor: null, priceUnit: "" });
  });

  it("says when in the site's words", async () => {
    const saved = await get(await club());
    expect(serviceTimes(tueely.site, saved).map((time) => [time.days, plain(time.time), time.note])).toEqual([
      ["Monday and Wednesday", "5:00 – 6:30 p.m.", "Girls"],
      ["Saturday", "10:00 a.m.", ""],
    ]);
    const dates = (startsOn: string | null, endsOn: string | null) => plain(serviceDates(tueely.site, { startsOn, endsOn }, "2027-02-01"));
    expect([dates("2027-01-12", "2027-06-20"), dates("2027-03-01", null), dates("2027-01-12", null), dates(null, "2027-06-20"), dates(null, null)]).toEqual(["January 12 – June 20, 2027", "Starts March 1, 2027", undefined, "Until June 20, 2027", undefined]);
  });

  it("is over after its last day, whatever else was said", () => {
    const status = (availability: Service["availability"], endsOn: string | null) => serviceStatus(tueely.site, { availability, endsOn }, "2027-02-01")?.kind;
    expect([status("open", "2027-02-01"), status("open", "2027-01-31"), status("", null), status("few", null)]).toEqual(["open", "over", undefined, "few"]);
  });

  it("leads where the owner said, unless nobody can join", async () => {
    const site = testContext({ site: tueely.site.site, modules: [services(), bookings(), enquiries(), forms()] }).tueely.site;
    const leads = async (overrides: Partial<ServiceInput>) => serviceAction(site, await get(await club({ name: "Chess", buttonHref: "/forms/join", buttonLabel: "Register", ...overrides })));
    expect(await leads({})).toEqual({ href: "/forms/join?for=chess", label: "Register" });
    expect(await leads({ buttonLabel: "" })).toMatchObject({ label: "Sign up" });
    expect(await leads({ availability: "waitlist" })).toMatchObject({ href: expect.stringMatching(/^\/forms\/join\?for=/), label: "Join the waiting list" });
    expect(await leads({ buttonHref: "https://example.com/join" })).toMatchObject({ href: "https://example.com/join" });
    expect(await leads({ buttonHref: "/about?x=1#join" })).toMatchObject({ href: "/about?x=1#join" });
    expect(await leads({ buttonHref: "/about#join" })).toMatchObject({ href: expect.stringMatching(/^\/about\?for=chess-\d+#join$/) });
    for (const availability of ["full", "soon"] as const) expect(await leads({ availability })).toEqual({ href: "/contact?about=Chess", label: "Get in touch" });
    expect(await leads({ endsOn: "2020-01-01" })).toMatchObject({ label: "Get in touch" });
    // Forms switched off since: booking it is what's left.
    const without = serviceAction(site.without(["forms"]), await get(await club({ name: "Go", buttonHref: "/forms/join" })));
    expect(without).toMatchObject({ href: "/book?service=go" });
  });

  it("has a second button to come and try it, when its own leads elsewhere and there's room", async () => {
    const site = testContext({ site: tueely.site.site, modules: [services(), bookings(), forms()] }).tueely.site;
    const visit = async (overrides: Partial<ServiceInput>) => serviceVisit(site, await get(await club({ name: "Chess", buttonHref: "/forms/join", ...overrides })));
    expect(await visit({})).toEqual({ href: "/book?service=chess", label: "Book this" });
    expect(await visit({ availability: "few" })).not.toBeNull();
    for (const without of [{ isBookable: false }, { buttonHref: "" }, { availability: "waitlist" }, { availability: "full" }, { endsOn: "2020-01-01" }] as const) expect(await visit(without)).toBeNull();
    expect(serviceVisit(site.without(["bookings"]), await get(await club({ name: "Go", buttonHref: "/forms/join" })))).toBeNull();
  });

  it("is offered to people only while there's room", async () => {
    const names = async (filter: Parameters<typeof listServices>[1]) => (await listServices(db, filter)).map((service) => service.name);
    await club({ name: "Open" });
    await club({ name: "Waiting", availability: "waitlist" });
    await club({ name: "Full", availability: "full" });
    await club({ name: "Over", endsOn: "2020-01-01" });
    expect(await names({ joinable: true })).toEqual(["Open", "Waiting"]);
    expect(await names({ bookable: true })).toEqual(["Open"]);
    expect(await names({})).toHaveLength(4);
  });

  it("is copied hidden, with everything but its address", async () => {
    const saved = await get(await club({ isFeatured: true }));
    const copy = await get(await copyService(db, saved, "Chess club (copy)"));
    expect(copy).toMatchObject({ name: "Chess club (copy)", slug: "chess-club-copy", isVisible: false, isFeatured: false, times: TIMES, priceUnit: "month" });
  });
});

describe("when it's on", () => {
  const time = (days: Service["times"][number]["days"], starts: string, ends = "", note = "") => ({ days, starts, ends, note });
  const view = async (...times: readonly ReturnType<typeof time>[]) => {
    const id = await add({ name: "Reading", times: times.map((entry, index) => ({ id: `t${index}`, ...entry })) });
    const { times: said, moreTimes } = serviceView(tueely.site, (await getService(db, id))!);
    return { said: said.map((entry) => [entry.days, entry.time.replace(/\s/g, " "), entry.each.length, entry.note]), moreTimes };
  };

  it("is said once for several on the same days, with each one's end for its own page", async () => {
    expect(await view(time(["mon", "wed"], "17:00", "18:00"), time(["mon", "wed"], "16:00", "17:00"), time(["sat"], "09:00", "10:00"))).toEqual({
      said: [
        ["Monday and Wednesday", "4:00 or 5:00 p.m.", 2, ""],
        ["Saturday", "9:00 – 10:00 a.m.", 0, ""],
      ],
      moreTimes: null,
    });
    // Two groups at the same hour are two.
    expect((await view(time(["sun"], "13:00", "15:00", "Boys"), time(["sun"], "13:00", "15:00", "Girls"))).said).toHaveLength(2);
  });

  it("is cut short on a card, unless only one more would be left out", async () => {
    const days = ["mon", "tue", "wed", "thu", "fri", "sat"] as const;
    const on = (count: number) => view(...days.slice(0, count).map((day) => time([day], "17:00")));
    expect((await on(5)).moreTimes).toBeNull();
    expect((await on(6)).moreTimes).toBe("And 2 more");
  });
});

describe("the week", () => {
  const time = (id: string, days: Service["times"][number]["days"], starts: string, note = "") => ({ id, days, starts, ends: "", note });
  const week = async (today: string) => weekOf(tueely.site, await listServices(db), today);

  it("puts everything under its day, in the order of the clock", async () => {
    await add({ name: "Sewing", times: [time("a", ["mon", "sat"], "18:00")], audience: "Beginners" });
    await add({ name: "Pottery", times: [time("a", ["mon"], "09:30", "Upstairs"), time("b", ["mon"], "")] });
    await add({ name: "Haircut" });
    // 1 February 2027 is a Monday.
    const board = (await week("2027-02-01"))!;
    expect(board.title).toBe("The week");
    expect(board.days.map((day) => [day.day, day.isToday, ...day.entries.map((entry) => entry.name)])).toEqual([
      ["mon", true, "Pottery", "Sewing", "Pottery"],
      ["sat", false, "Sewing"],
    ]);
    // What's said of the time, or else who it's for.
    expect(board.days[0]!.entries.map((entry) => entry.note)).toEqual(["Upstairs", "Beginners", ""]);
    await add({ name: "Weaving", times: [time("a", ["tue"], "18:00", "Girls, ages 10 to 12")], audience: "Ages 6 to 14" });
    expect((await week("2027-02-01"))!.days[1]!.entries[0]!.note).toBe("Girls, ages 10 to 12");
  });

  it("says a class that's on several times in a day once, with when each begins", async () => {
    const times = ["16:00", "17:00", "19:00"].map((starts, index) => time(`t${index}`, ["mon", "wed"], starts));
    await add({ name: "Reading", times: [...times, time("late", ["wed"], "20:00", "Adults"), time("other", ["wed"], "18:00")] });
    const [monday, wednesday] = (await week("2027-02-01"))!.days;
    const said = (day: typeof monday) => day!.entries.map((entry) => [entry.time.replace(/\s/g, " "), entry.note]);
    expect(said(monday)).toEqual([["4:00, 5:00 or 7:00 p.m.", ""]]);
    // Whichever other days each is on.
    expect(said(wednesday)).toEqual([["4:00, 5:00, 6:00 or 7:00 p.m.", ""], ["8:00 p.m.", "Adults"]]);
  });

  it("opens with today, or the next day with something on", async () => {
    await add({ name: "Sewing", times: [time("a", ["tue", "fri"], "18:00")] });
    const start = async (today: string) => (await week(today))!.start;
    // From Monday 1 to Saturday 6 February 2027.
    expect(await Promise.all(["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-05", "2027-02-06"].map(start))).toEqual(["tue", "tue", "fri", "fri", "tue"]);
  });

  it("shows the coming term when nothing's on now", async () => {
    await add({ name: "Winter pottery", times: [time("a", ["tue"], "18:00")], endsOn: "2027-01-30" });
    await add({ name: "Spring pottery", times: [time("a", ["tue"], "18:00")], startsOn: "2027-04-05" });
    await add({ name: "Summer camp", times: [time("a", ["mon"], "09:00")], startsOn: "2027-07-05", endsOn: "2027-07-16" });
    expect((await week("2027-01-20"))!.days.flatMap((day) => day.entries.map((entry) => entry.name))).toEqual(["Winter pottery"]);
    const next = (await week("2027-02-10"))!;
    expect(next.title).toBe("The week of April 5, 2027");
    expect(next.days.map((day) => [day.day, day.isToday, ...day.entries.map((entry) => entry.name)])).toEqual([["tue", false, "Spring pottery"]]);
    expect(await week("2030-01-01")).toMatchObject({ title: "The week" });
    await listServices(db).then((all) => Promise.all(all.map((service) => saveService(db, service.id, { ...service, endsOn: "2027-08-01" }))));
    expect(await week("2030-01-01")).toBeNull();
  });

  it("goes by the coming term when only a little is left on now, but not for a few extra things later", async () => {
    await add({ name: "Holiday club", times: [time("a", ["wed"], "10:00")], endsOn: "2027-01-08" });
    for (const name of ["Sewing", "Pottery", "Weaving"]) await add({ name, times: [time("a", ["thu"], "18:00")], startsOn: "2027-01-14" });
    // 30 December 2026 is a Wednesday, and the term starts on a Thursday.
    expect((await week("2026-12-30"))!.title).toBe("The week");
    await add({ name: "Glazing", times: [time("a", ["fri"], "18:00")], startsOn: "2027-01-14" });
    const coming = (await week("2026-12-30"))!;
    expect(coming.title).toBe("The week of January 11, 2027");
    expect(coming.days.flatMap((day) => day.entries.map((entry) => entry.name))).toEqual(["Sewing", "Pottery", "Weaving", "Glazing"]);
  });
});

describe("its pages", () => {
  const route = (id: string, path: string, page: { loader: unknown; action?: unknown; default: Parameters<typeof createElement>[0] }) =>
    [{ id, path, loader: page.loader, ...(page.action ? { action: page.action } : {}), element: createElement(page.default) }] as unknown as AgnosticDataRouteObjectish[];

  it("show when, for whom and for how much, as a list or as cards", async () => {
    const { db: fresh } = testDatabase("services");
    const config = { site, modules: [services(), enquiries()] };
    const { context } = testContext(config, { db: fresh });
    const times = [{ id: "a", days: ["mon" as const], starts: "17:00", ends: "18:00", note: "Level 2" }];
    await saveService(fresh, null, details({ name: "Pottery", audience: "Ages 8 to 14", times, priceUnit: "term", priceNote: "Books are included.", prices: [{ id: "r", label: "Registration", minor: 4000, unit: "year" }], availability: "few" }));
    await saveService(fresh, null, details({ name: "Sewing", times }));
    const list = await renderPage(context, route("services.index", "/services", listPage), "https://demo.example/services");
    const cards = async () => {
      await fresh.prepare("INSERT INTO core_settings (key, value) VALUES ('services.layout', '\"cards\"')").run();
      return renderPage(testContext(config, { db: fresh }).context, route("services.index", "/services", listPage), "https://demo.example/services");
    };
    for (const page of [list, await cards()]) {
      const { html } = page as { html: string };
      for (const words of ["Ages 8 to 14", "$85 a term", "A few places left", "Level 2", "The week"]) expect(html).toContain(words);
    }
    const item = (await renderPage(context, route("services.item", "/services/:service", itemPage), "https://demo.example/services/pottery")) as { html: string };
    for (const words of ["Ages 8 to 14", "$85 a term", "Registration", "$40 a year", "Books are included.", "A few places left"]) expect(item.html).toContain(words);
  });

  it("are written in the admin", async () => {
    const { db: fresh } = testDatabase("services", "forms");
    const owner = await signedIn({ site, modules: [services(), forms(), enquiries()] }, fresh, { id: "owner", name: "Odile", role: "owner" });
    const page = route("services.adminItem", "/admin/services/:id", adminPage);
    const lists = (value: object) => JSON.stringify({ times: [], prices: [], ...value });
    const fields = { name: "Chess", priceKind: "fixed", price: "75", priceUnit: "month", button: "/forms/join", isVisible: "1" };
    const sent = await owner.send(page, "/admin/services/new", { ...fields, lists: lists({ times: [{ id: "a", days: ["fri"], starts: "17:00", ends: "18:00", note: "" }], prices: [{ id: "b", label: "Books", amount: "12.50", unit: "" }] }) });
    expect((sent as Response).status).toBe(302);
    const [saved] = await listServices(fresh);
    expect(saved).toMatchObject({ name: "Chess", priceMinor: 7500, priceUnit: "month", buttonHref: "/forms/join", times: [{ days: ["fri"], starts: "17:00" }], prices: [{ label: "Books", minor: 1250 }] });

    const problem = async (change: Record<string, string>) => ((await owner.send(page, `/admin/services/${saved!.id}`, { ...fields, lists: lists({}), ...change })) as { actionData: { field?: string } }).actionData.field;
    expect(await problem({ price: "a lot" })).toBe("price");
    expect(await problem({ lists: lists({ prices: [{ id: "b", label: "Books", amount: "?", unit: "" }] }) })).toBe("prices");
    expect(await problem({ button: "other", buttonHref: "www.example.com" })).toBe("button");
    expect(await problem({ startsOn: "2027-02-02", endsOn: "2027-02-01" })).toBe("dates");
    expect(await problem({ name: " " })).toBe("name");
    expect((await getService(fresh, saved!.id))!.prices).toHaveLength(1);
    const copied = (await owner.send(page, `/admin/services/${saved!.id}`, { intent: "copy" })) as Response;
    expect(copied.status).toBe(302);
    expect((await listServices(fresh, { includeHidden: true })).map((service) => service.name)).toEqual(["Chess", "Chess (copy)"]);
  });
});

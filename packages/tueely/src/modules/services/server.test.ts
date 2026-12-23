import { beforeEach, describe, expect, it } from "vitest";
import { testContext, testDatabase } from "../../testing/index.js";
import type { Database } from "../../server/index.js";
import { bookings } from "../bookings/index.js";
import { enquiries } from "../enquiries/index.js";
import { services } from "./index.js";
import {
  deleteServiceGroup,
  getService,
  getServicePage,
  listServiceGroups,
  listServices,
  moveService,
  saveService,
  saveServiceGroup,
  serviceAction,
  serviceDuration,
  serviceFacts,
  servicePrice,
  serviceStructuredData,
  underHeadings,
  type ServiceInput,
} from "./server.js";

const site = { name: "Demo Studio", timezone: "America/Toronto", locale: "en-CA", currency: "CAD" };
const { tueely } = testContext({ site, modules: [services(), bookings(), enquiries({ quotes: true })] });
let db: Database;
beforeEach(() => {
  ({ db } = testDatabase("services"));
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
    const price = (priceKind: ServiceInput["priceKind"], priceMinor: number | null = 8500) => servicePrice(tueely.site, { priceKind, priceMinor });
    expect(price("fixed")).toBe("$85");
    expect(price("from")).toBe("From $85");
    expect(price("hour", 8550)).toBe("$85.50 an hour");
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

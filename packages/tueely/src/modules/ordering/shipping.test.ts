import type { DatabaseSync } from "node:sqlite";
import { createElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { SiteConfig } from "../../core/index.js";
import type { Database, OutgoingMail, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase, type AgnosticDataRouteObjectish } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { computeTotals } from "./pricing.js";
import * as adminOrder from "./routes/admin-order.js";
import * as adminShipping from "./routes/admin-shipping.js";
import * as adminSlip from "./routes/admin-slip.js";
import * as board from "./routes/admin-board.js";
import * as cartApi from "./routes/api-cart.js";
import * as checkout from "./routes/checkout.js";
import * as orderStatus from "./routes/order-status.js";
import {
  advanceOrder,
  getOrder,
  listBoard,
  listDeliveries,
  mailAboutParcel,
  markPaid,
  orderingConfig,
  placeOrder,
  salesFigures,
  sendOrder,
  setTracking,
  type OrderWithLines,
  type PlaceOrderInput,
} from "./server.js";
import { countriesFor, dependsOnRegion, mustCollect, NO_SHIPPING, ratesFor, readShipping, readShipTo, readTracking, shippingFee, type ShippingPlan } from "./shipping.js";

const RATES = [
  { id: "canada", name: "Standard", places: ["CA"], priceMinor: 900, eachMinor: 200, freeOverMinor: 6000, takes: "4 to 8 working days" },
  { id: "fast", name: "Express", places: ["CA"], priceMinor: 2100 },
  { id: "near", name: "By bicycle", places: ["CA-ON"], priceMinor: 500 },
  { id: "paused", name: "Pigeon", places: ["CA-ON"], priceMinor: 1, on: false },
  { id: "world", name: "Standard", places: [], priceMinor: 3000, taxRate: 0 },
];
const PLAN: ShippingPlan = readShipping({ on: true, rates: RATES, categories: ["books"], isTaxed: true, note: "We post on Fridays." });

describe("what the owner decided", () => {
  it("is nothing at all until it's written", () => {
    for (const value of [null, undefined, "yes", [], 3]) expect(readShipping(value)).toEqual(NO_SHIPPING);
    expect(readShipping({ on: "true", rates: [{ name: "" }, "x", null], categories: [1, "", "books"] })).toEqual({ ...NO_SHIPPING, categories: ["books"] });
  });

  it("keeps only places that exist and amounts that make sense", () => {
    const [rate] = readShipping({ rates: [{ id: "a", name: " Standard ", places: ["CA", "CA", "CA-ON", "CA-ZZ", "XX", 4], priceMinor: -5, eachMinor: 1.6, freeOverMinor: "9", taxRate: 9000 }] }).rates;
    expect(rate).toEqual({ id: "a", on: true, name: "Standard", places: ["CA", "CA-ON"], priceMinor: 0, eachMinor: 2, freeOverMinor: 0, takes: "", taxRate: null });
  });

  it("gives whoever has a price of their own only that", () => {
    const ids = (country: string, region = "") => ratesFor(PLAN, country, region).map((rate) => rate.id);
    expect(ids("CA", "ON")).toEqual(["near"]);
    expect(ids("CA", "QC")).toEqual(["canada", "fast"]);
    expect(ids("CA")).toEqual(["canada", "fast"]);
    expect(ids("NZ")).toEqual(["world"]);
    expect(ids("")).toEqual([]);
    expect(ids("XX")).toEqual([]);
    expect([dependsOnRegion(PLAN, "CA"), dependsOnRegion(PLAN, "NZ")]).toEqual([true, false]);
  });

  it("lists the countries it can go to", () => {
    expect(countriesFor(PLAN).length).toBeGreaterThan(200);
    expect(countriesFor(readShipping({ rates: RATES.slice(0, 3) }))).toEqual(["CA"]);
    expect(countriesFor(readShipping({ rates: [RATES[3]] }))).toEqual([]);
  });

  it("charges for the first thing, then for each one after it", () => {
    const [canada] = PLAN.rates;
    expect(shippingFee(canada!, { subtotalMinor: 1800, count: 1 })).toBe(900);
    expect(shippingFee(canada!, { subtotalMinor: 5400, count: 3 })).toBe(1300);
    expect(shippingFee(canada!, { subtotalMinor: 6000, count: 3 })).toBe(0);
  });

  it("finds what can't go", () => {
    expect(mustCollect(PLAN, [{ categoryId: "books" }, { categoryId: "lunch" }])).toEqual({ categoryId: "lunch" });
    expect(mustCollect(PLAN, [{ categoryId: null }])).toEqual({ categoryId: null });
    expect(mustCollect(PLAN, [{ categoryId: "books" }])).toBeNull();
    expect(mustCollect({ ...PLAN, categories: [] }, [{ categoryId: null }])).toBeNull();
  });
});

describe("the address", () => {
  const typed = { country: "ca", line1: " 9  Hollow Lane", line2: "", city: "Guelph", region: "ON", postalCode: "n1h0a1" };

  it("is tidied", () => {
    expect(readShipTo(typed)).toEqual({ ok: true, address: { country: "CA", line1: "9  Hollow Lane", line2: "", city: "Guelph", region: "ON", postalCode: "N1H 0A1" } });
    expect(readShipTo({ country: "KE", line1: "4 Moi Avenue", city: "Nairobi" })).toMatchObject({ ok: true, address: { region: "", postalCode: "" } });
  });

  it.each([
    ["country", { country: "" }],
    ["country", { country: "XX" }],
    ["line1", { line1: "9" }],
    ["city", { city: " " }],
    ["region", { region: "Ontario" }],
    ["postalCode", { postalCode: "05401" }],
  ])("asks for the %s again", (part, over) => {
    expect(readShipTo({ ...typed, ...over })).toEqual({ ok: false, part });
  });
});

describe("following a parcel", () => {
  it("makes the link from the number, or takes the one that was pasted", () => {
    expect(readTracking({ carrier: "FedEx", number: " 1234 5678 ", url: "" })).toEqual({ carrier: "FedEx", number: "12345678", url: "https://www.fedex.com/fedextrack/?trknbr=12345678" });
    expect(readTracking({ carrier: "Bike Bros", number: "7", url: "https://example.com/t/7" })).toEqual({ carrier: "Bike Bros", number: "7", url: "https://example.com/t/7" });
    expect(readTracking({ carrier: "DHL", number: "99", url: "" })).toEqual({ carrier: "DHL", number: "99", url: "" });
    expect(readTracking({ carrier: "", number: "", url: "javascript:alert(1)" })).toBeNull();
    // A path on this site isn't somewhere to follow a parcel.
    expect(readTracking({ carrier: "", number: "", url: "/orders" })).toBeNull();
  });
});

describe("totals", () => {
  const goods = { lines: [{ unitPriceMinor: 2000, quantity: 1, isTaxable: true }], distanceKm: null, isDelivery: false };
  const pricing = { taxRate: 1300, taxIncluded: false, taxDelivery: false, delivery: null, tips: false };

  it("adds what it costs to send, taxed or not, at the rate where it's going", () => {
    expect(computeTotals({ ...goods, pricing, shipping: { feeMinor: 1000, isTaxed: true, taxRate: null } })).toMatchObject({ deliveryMinor: 1000, taxMinor: 390, totalMinor: 3390 });
    expect(computeTotals({ ...goods, pricing, shipping: { feeMinor: 1000, isTaxed: false, taxRate: 500 } })).toMatchObject({ taxMinor: 100, totalMinor: 3100 });
    expect(computeTotals({ ...goods, pricing, shipping: { feeMinor: 1000, isTaxed: true, taxRate: 0 } })).toMatchObject({ taxMinor: 0, totalMinor: 3000 });
  });
});

describe("a site that sends orders", () => {
  let sqlite: DatabaseSync;
  let db: Database;
  let tueely: TueelyServerContext;
  let context: ReturnType<typeof testContext>["context"];
  let sentMail: OutgoingMail[];
  const env = { STRIPE_SECRET_KEY: "sk_test_exampleexample", EMAIL: { send: async (mail: OutgoingMail) => void sentMail.push(mail) } };
  const config = (settings: Readonly<Record<string, unknown>> = {}): SiteConfig => ({
    site: { name: "Demo Books", url: "https://demo.example", locale: "en-CA", currency: "CAD", timezone: "America/Toronto", contact: { email: "hello@example.com", address: { street: "1 Example St", city: "Toronto", region: "ON", country: "CA" } } },
    modules: [catalog(), ordering({ shipping: true, delivery: true })],
    admin: true,
    mail: { from: "noreply@example.com" },
    settings: { "ordering.shipping": { on: true, rates: RATES, categories: ["books"], isTaxed: true, note: "We post on Fridays." }, "ordering.taxRate": 500, "ordering.tips": true, "core.mail": { on: { "ordering.sent": true } }, ...settings },
  });
  const set = (settings?: Readonly<Record<string, unknown>>) => ({ context, tueely } = testContext(config(settings), { db, env }));

  beforeEach(() => {
    sentMail = [];
    ({ db, sqlite } = testDatabase("catalog", "ordering"));
    set();
    sqlite.exec(`
      INSERT INTO catalog_categories (id, name, position) VALUES ('books', 'Books', 1), ('lunch', 'Lunch', 2);
      INSERT INTO catalog_items (id, category_id, name, price_minor, position, stock_count) VALUES ('blue', 'books', 'The Blue Book', 1800, 1, 5), ('soup', 'lunch', 'Soup', 900, 2, NULL);
    `);
  });

  const input = (over: Partial<PlaceOrderInput> = {}): PlaceOrderInput => ({
    fulfillment: "shipping",
    when: "asap",
    address: "",
    addressDetails: "",
    shipTo: { line1: "5 rue du Quai", city: "Rimouski", region: "QC", postalCode: "g5l0a1", country: "CA" },
    rateId: "canada",
    name: "Priya Shah",
    phone: "416-555-0123",
    email: "priya@example.com",
    notes: "",
    tipMinor: 500,
    payment: "card",
    lines: [{ itemId: "blue", quantity: 2 }],
    expectedTotalMinor: null,
    ...over,
  });
  const place = async (over?: Partial<PlaceOrderInput>) => placeOrder(tueely, await orderingConfig(tueely), input(over), { origin: "https://demo.example", guestHash: null, isStripeTest: false });
  const placed = async (over?: Partial<PlaceOrderInput>): Promise<OrderWithLines> => {
    const result = await place(over);
    if (!result.ok) throw new Error(result.problem.key);
    await markPaid(db, result.order.id, { paymentIntent: "pi_1", sessionId: "cs_1", amountMinor: result.order.totalMinor });
    return (await getOrder(db, result.order.id))!;
  };

  it("takes an order with an address, a price and no time", async () => {
    const order = await placed();
    // Two books and what it costs to send them, and tax on both. No tip.
    expect(order).toMatchObject({ fulfillment: "shipping", status: "new", subtotalMinor: 3600, deliveryMinor: 1100, taxMinor: 235, tipMinor: 0, totalMinor: 4935, promisedAt: null, scheduledFor: null });
    expect(order.address).toBe("5 rue du Quai, Rimouski QC G5L 0A1");
    expect(order.shipping).toEqual({ method: "Standard", takes: "4 to 8 working days", to: { line1: "5 rue du Quai", line2: "", city: "Rimouski", region: "QC", postalCode: "G5L 0A1", country: "CA" } });
    // The column's check has no word for it: a site that goes back to an older version still has the address and the fee.
    expect(rows(sqlite, "SELECT fulfillment, ship_method FROM ordering_orders")).toEqual([{ fulfillment: "delivery", ship_method: "Standard" }]);
  });

  it.each([
    ["ordering.problem.no.in_store", "payment", { payment: "in_store" as const }],
    ["ordering.problem.address.postalCode", "postalCode", { shipTo: { line1: "5 rue du Quai", city: "Rimouski", region: "QC", postalCode: "", country: "CA" } }],
    ["ordering.problem.mustCollect", "cart", { lines: [{ itemId: "blue", quantity: 1 }, { itemId: "soup", quantity: 1 }] }],
    // Offered in Quebec, not in Ontario.
    ["ordering.problem.rate", "rate", { shipTo: { line1: "9 Hollow Lane", city: "Guelph", region: "ON", postalCode: "N1H 0A1", country: "CA" } }],
    ["ordering.problem.priceChanged", "cart", { expectedTotalMinor: 100 }],
  ])("refuses one with %s", async (key, field, over) => {
    expect(await place(over)).toMatchObject({ ok: false, problem: { key }, field });
    // And the stock is as it was.
    expect(rows(sqlite, "SELECT stock_count FROM catalog_items WHERE id = 'blue'")).toEqual([{ stock_count: 5 }]);
  });

  it("isn't offered while it's off, without a price, or without card payment", async () => {
    for (const plan of [null, { on: false, rates: RATES }, { on: true, rates: [] }]) {
      set({ "ordering.shipping": plan });
      expect((await orderingConfig(tueely)).shipping).toBeNull();
      expect(await place()).toMatchObject({ ok: false, problem: { key: "ordering.problem.no.shipping" } });
    }
    const quiet = testContext(config(), { db, env: {} });
    expect((await orderingConfig(quiet.tueely)).shipping).toBeNull();
  });

  it("can be the only way to get something", async () => {
    set({ "ordering.pickup": false, "ordering.delivery": false });
    expect((await orderingConfig(tueely)).accepting).toBe(true);
    expect(await place()).toMatchObject({ ok: true });
    expect(await place({ fulfillment: "pickup" })).toMatchObject({ ok: false, problem: { key: "ordering.problem.no.pickup" } });
  });

  it("goes from the board to the post, and says where it is", async () => {
    const order = await placed();
    expect(await advanceOrder(db, order.id, "accepted", "Kit")).toEqual({ ok: true });
    expect((await listBoard(db)).map((entry) => entry.fulfillment)).toEqual(["shipping"]);
    // It isn't the driver's.
    expect(await listDeliveries(db)).toEqual([]);
    expect(await sendOrder(db, order.id, readTracking({ carrier: "Canada Post", number: "0000 1111", url: "" }), "Kit")).toEqual({ ok: true });
    const gone = (await getOrder(db, order.id))!;
    expect(gone).toMatchObject({ status: "completed", tracking: { carrier: "Canada Post", number: "00001111" } });
    // Once.
    expect(await sendOrder(db, order.id, null, "Kit")).toMatchObject({ ok: false });
    expect(await setTracking(db, order.id, readTracking({ carrier: "Canada Post", number: "00002222", url: "" }), "Kit")).toEqual({ ok: true });
    expect(rows(sqlite, "SELECT status, note FROM ordering_events ORDER BY id DESC LIMIT 2")).toEqual([
      { status: "tracking", note: "Canada Post 00002222" },
      { status: "completed", note: "Canada Post 00001111" },
    ]);
    expect((await salesFigures(db, "America/Toronto")).byFulfillment).toEqual({ pickup: 0, delivery: 0, shipping: 1, counter: 0 });
  });

  it("lets a delivery be followed, too, and nothing that's collected", async () => {
    const order = await placed();
    sqlite.exec("UPDATE ordering_orders SET ship_method = NULL, status = 'out_for_delivery'");
    expect(await sendOrder(db, order.id, null, "Kit")).toMatchObject({ ok: false });
    expect(await setTracking(db, order.id, readTracking({ carrier: "Bike Bros", number: "", url: "https://example.com/t/7" }), "Kit")).toEqual({ ok: true });
    sqlite.exec("UPDATE ordering_orders SET fulfillment = 'pickup', status = 'ready'");
    expect(await setTracking(db, order.id, null, "Kit")).toMatchObject({ ok: false, problem: { key: "ordering.problem.cantMove" } });
  });

  it("emails the customer once it has left", async () => {
    const { tueely: mailing, waited } = testContext(config(), { db, env });
    const order = await placed();
    await sendOrder(db, order.id, readTracking({ carrier: "Canada Post", number: "00001111", url: "" }), "Kit");
    mailAboutParcel(mailing, (await getOrder(db, order.id))!);
    await Promise.all(waited);
    expect(sentMail).toHaveLength(1);
    expect(sentMail[0]).toMatchObject({ to: "priya@example.com", subject: `Your order ${order.code} is on its way`, replyTo: "hello@example.com" });
    for (const part of ["Hello Priya", "Canada Post", "00001111", "5 rue du Quai\nRimouski QC G5L 0A1", "2 × The Blue Book", "https://www.canadapost-postescanada.ca/track-reperage/en#/details/00001111"]) expect(sentMail[0]!.text).toContain(part);
  });

  const page = (id: string, path: string, module: Partial<Record<"loader" | "action" | "default", unknown>>) => [{ id, path, loader: module.loader, action: module.action, ...(module.default ? { element: createElement(module.default as Parameters<typeof createElement>[0]) } : {}) }] as unknown as AgnosticDataRouteObjectish[];

  it("prices sending while the address is being typed", async () => {
    const ask = async (body: Record<string, unknown>) => {
      const request = new Request("https://demo.example/api/cart", { method: "POST", body: JSON.stringify({ lines: [{ itemId: "blue", quantity: 1 }], fulfillment: "shipping", ...body }) });
      return (await ((await cartApi.action({ context, request, params: {} } as unknown as Parameters<typeof cartApi.action>[0])) as Response).json()) as cartApi.CartPricing;
    };
    // Ontario has a price of its own, so Canada isn't enough to go by.
    expect((await ask({ country: "CA" })).shipping).toBeNull();
    const quebec = await ask({ country: "CA", region: "QC", rateId: "fast", tipMinor: 900 });
    expect(quebec.shipping).toEqual({ ok: true, chosen: "fast", rates: [{ id: "canada", name: "Standard", takes: "4 to 8 working days", price: "$9.00" }, { id: "fast", name: "Express", takes: "", price: "$21.00" }] });
    expect(quebec.totals).toMatchObject({ deliveryMinor: 2100, taxMinor: 195, tipMinor: 0, totalMinor: 4095 });
    // The last choice isn't offered here, so it's the first that is.
    expect(await ask({ country: "NZ", rateId: "fast" })).toMatchObject({ shipping: { ok: true, chosen: "world" }, totals: { deliveryMinor: 3000, taxMinor: 0 } });
    expect(await ask({ country: "NZ", lines: [{ itemId: "soup", quantity: 1 }] })).toMatchObject({ problemItem: "soup", shipping: { ok: false, message: "Soup can’t be sent. Choose another way to get your order, or take that out of it." } });
  });

  it("tells the checkout which countries there are, and what they call things", async () => {
    const data = (await checkout.loader({ context, request: new Request("https://demo.example/checkout"), params: {} } as unknown as Parameters<typeof checkout.loader>[0])) as Awaited<ReturnType<typeof checkout.loader>>;
    expect(data.shipping).toMatchObject({ start: "CA", only: null, regionWords: { CA: "Province or territory", US: "State" }, codeWords: { US: "ZIP code", GB: "Postcode" }, note: "We post on Fridays." });
    expect(data.shipping?.regions.CA).toHaveLength(13);
    set({ "ordering.shipping": { on: true, rates: [RATES[0]] } });
    const home = await checkout.loader({ context, request: new Request("https://demo.example/checkout"), params: {} } as unknown as Parameters<typeof checkout.loader>[0]);
    expect(home.shipping).toMatchObject({ only: "We only send within Canada for now.", countries: [{ code: "CA", name: "Canada" }], needsCode: ["CA"] });
  });

  it("shows whoever ordered how far it's got", async () => {
    const order = await placed();
    const routes = page("ordering.order", "/order/:token", orderStatus);
    const see = async () => ((await renderPage(context, routes, `https://demo.example/order/${order.token}`)) as { html: string }).html;
    const before = await see();
    for (const text of ["Order received", "Being packed", "Sent", "We’ll email you when it leaves.", "5 rue du Quai, Rimouski QC G5L 0A1", "Standard, 4 to 8 working days", "Shipping"]) expect(before).toContain(text);
    expect(before).not.toContain("See where it is");
    await sendOrder(db, order.id, readTracking({ carrier: "Canada Post", number: "00001111", url: "" }), "Kit");
    const after = await see();
    for (const text of ["See where it is", "It left today.", "Canada Post 00001111", 'href="https://www.canadapost-postescanada.ca/track-reperage/en#/details/00001111"']) expect(after).toContain(text);
  });

  describe("for staff", () => {
    /** The admin as a manager uses it: what a page says, before and after its form is sent. */
    const staff = async () => {
      const { open, send } = await signedIn(config(), db, { id: "kit", name: "Kit Halvorsen", role: "manager" }, env);
      const html = (page: Awaited<ReturnType<typeof open>>) => (page instanceof Response ? `${page.status} ${page.headers.get("Location")}` : page.html);
      return { open: async (...at: Parameters<typeof open>) => html(await open(...at)), send: async (...at: Parameters<typeof send>) => html(await send(...at)) };
    };

    it("marks it as sent on the order's page, and prints a slip without prices", async () => {
      const order = await placed({ notes: "It's a present." });
      const { open, send } = await staff();
      const routes = page("ordering.adminOrder", "/admin/orders/:id", adminOrder);
      const before = await open(routes, `/admin/orders/${order.id}`);
      for (const text of ["Send it", "Copy the address", "Packing slip", "Canada Post", "Someone else"]) expect(before).toContain(text);
      // The board sends people here.
      expect(await open(page("ordering.board", "/admin/orders", board), "/admin/orders")).toContain("Ordered today");
      expect(await send(routes, `/admin/orders/${order.id}`, { intent: "send", carrier: "other", otherCarrier: "Bike Bros", number: "7", link: "bikebros" })).toContain("starts with https://");
      expect(await send(routes, `/admin/orders/${order.id}`, { intent: "send", carrier: "UPS", number: "1Z 999" })).toContain(`Order ${order.code} is marked as sent.`);
      expect(rows(sqlite, "SELECT status, carrier, tracking_number, tracking_url FROM ordering_orders")).toEqual([{ status: "completed", carrier: "UPS", tracking_number: "1Z999", tracking_url: "https://www.ups.com/track?tracknum=1Z999" }]);

      const slip = await open(page("ordering.slip", "/admin/orders/:id/slip", adminSlip), `/admin/orders/${order.id}/slip`);
      for (const text of ["Priya Shah", "5 rue du Quai", "Rimouski QC G5L 0A1", "The Blue Book", "It&#x27;s a present."]) expect(slip).toContain(text);
      expect(slip).not.toContain("$");
    });

    it("sets where orders go and what it costs", async () => {
      const { open, send } = await staff();
      const routes = page("ordering.shipping", "/admin/shipping", adminShipping);
      const shown = await open(routes, "/admin/shipping");
      for (const text of ["Everywhere else: $30", "Canada: $9, then $2 each, free from $60", "Ontario: $5", "Books", "Lunch"]) expect(shown).toContain(text);
      const rates = [{ id: "a1", on: true, name: "", places: ["US", "CA-BC"], price: "12.50", each: "", freeOver: "80", takes: "Ten days", tax: "7.5" }];
      const save = (list: unknown, more: Record<string, string> = {}) => send(routes, "/admin/shipping", { on: "1", what: "some", category: "books", note: "", lists: JSON.stringify({ rates: list }), ...more });
      // Sending parcels for nothing because of a typing mistake would be expensive.
      expect(await save([{ ...rates[0], name: "Standard", price: "twelve" }])).toContain("Check the amounts for Standard");
      expect(await save([{ ...rates[0], price: "" }])).toContain("Check the amounts for Standard");
      expect(rows(sqlite, "SELECT value FROM core_settings WHERE key = 'ordering.shipping'")).toEqual([]);
      await save(rates);
      expect(JSON.parse(rows<{ value: string }>(sqlite, "SELECT value FROM core_settings WHERE key = 'ordering.shipping'")[0]!.value)).toEqual({
        on: true,
        rates: [{ id: "a1", on: true, name: "Standard", places: ["US", "CA-BC"], priceMinor: 1250, eachMinor: 0, freeOverMinor: 8000, takes: "Ten days", taxRate: 750 }],
        categories: ["books"],
        isTaxed: false,
        note: "",
      });
    });
  });
});

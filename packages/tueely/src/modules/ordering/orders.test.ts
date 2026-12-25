import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import {
  advanceOrder,
  cancelOrder,
  deleteTestOrders,
  expireOrder,
  getOrder,
  listOrders,
  markPaid,
  orderingConfig,
  placeOrder,
  priceCart,
  recordRefund,
  salesFigures,
  type PlaceOrderInput,
} from "./server.js";

// Orders on a real SQLite database with the catalog's and ordering's
// tables. The site has no opening hours, so it's always open.
let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

beforeEach(() => {
  ({ db, sqlite } = testDatabase("catalog", "ordering"));
  ({ tueely } = testContext({ site: { name: "Demo Kitchen", url: "https://demo.example" }, modules: [catalog({ stock: true }), ordering()] }, { db }));
  sqlite.exec(`
    INSERT INTO catalog_categories (id, name, position) VALUES ('mains', 'Mains', 1);
    INSERT INTO catalog_items (id, category_id, name, price_minor, position, stock_count, max_per_order, is_orderable) VALUES
      ('curry', 'mains', 'Butter chicken', 1795, 1, NULL, NULL, 1),
      ('naan', 'mains', 'Naan', 350, 2, 3, NULL, 1),
      ('cake', 'mains', 'Cake', 900, 3, NULL, 2, 1),
      ('platter', 'mains', 'Party platter', 9000, 4, NULL, NULL, 0);
    INSERT INTO catalog_option_groups (id, item_id, name, min_select, max_select, position) VALUES ('spice', 'curry', 'Spice', 1, 1, 1);
    INSERT INTO catalog_options (id, group_id, name, price_minor, is_default, position) VALUES ('mild', 'spice', 'Mild', 0, 1, 1), ('hot', 'spice', 'Hot', 50, 0, 2);
  `);
});

const order = (overrides: Partial<PlaceOrderInput> = {}): PlaceOrderInput => ({
  fulfillment: "pickup",
  when: "asap",
  address: "",
  addressDetails: "",
  name: "Priya Shah",
  phone: "416-555-0123",
  email: "",
  notes: "",
  tipMinor: 0,
  payment: "in_store",
  lines: [{ itemId: "curry", quantity: 1, optionIds: ["hot"] }],
  expectedTotalMinor: null,
  ...overrides,
});

const place = async (overrides: Partial<PlaceOrderInput> = {}) =>
  placeOrder(tueely, await orderingConfig(tueely), order(overrides), { origin: "https://demo.example", guestHash: null, isStripeTest: false });

const stockOf = (id: string) => rows<{ stock_count: number | null }>(sqlite, "SELECT stock_count FROM catalog_items WHERE id = ?", id)[0]?.stock_count;

describe("priceCart", () => {
  it("prices each line from the catalog, with its choices", async () => {
    const cart = await priceCart(db, [
      { itemId: "curry", quantity: 2, optionIds: ["hot"] },
      { itemId: "naan", quantity: 1 },
    ]);
    expect(cart.ok && cart.lines.map((line) => [line.name, line.unitPriceMinor, line.quantity])).toEqual([
      ["Butter chicken", 1845, 2],
      ["Naan", 350, 1],
    ]);
  });

  it.each([
    [[], "ordering.problem.empty"],
    [[{ itemId: "gone", quantity: 1 }], "ordering.problem.gone"],
    [[{ itemId: "platter", quantity: 1 }], "ordering.problem.gone"],
    [[{ itemId: "curry", quantity: 1 }], "ordering.problem.tooFew"],
    [[{ itemId: "curry", quantity: 1, optionIds: ["mild", "hot"] }], "ordering.problem.tooMany"],
    [[{ itemId: "naan", quantity: 0 }], "ordering.problem.quantity"],
    [[{ itemId: "naan", quantity: 4 }], "ordering.problem.fewLeft"],
    [[{ itemId: "cake", quantity: 1 }, { itemId: "cake", quantity: 2 }], "ordering.problem.maxPerOrder"],
  ])("refuses a cart that can't be ordered: %j", async (lines, key) => {
    const cart = await priceCart(db, lines);
    expect(cart.ok ? null : cart.problem.key).toBe(key);
  });

  it("refuses an item that sold out", async () => {
    sqlite.exec("UPDATE catalog_items SET is_sold_out = 1 WHERE id = 'cake'");
    const cart = await priceCart(db, [{ itemId: "cake", quantity: 1 }]);
    expect(cart.ok ? null : cart.problem).toEqual({ key: "ordering.problem.soldOut", values: { name: "Cake" } });
  });
});

describe("placeOrder", () => {
  it("places an order to pay in store, straight onto the board", async () => {
    const result = await place({ lines: [{ itemId: "curry", quantity: 1, optionIds: ["hot"] }, { itemId: "naan", quantity: 2 }] });
    if (!result.ok) throw new Error(result.problem.key);
    expect(result.order).toMatchObject({ status: "new", channel: "online", fulfillment: "pickup", customerName: "Priya Shah", customerPhone: "+14165550123", totalMinor: 2545, paidMinor: 0 });
    expect(result.order.code).toMatch(/^A-[2-9A-Z]{4}$/);
    expect(result.order.lines.map((line) => line.name)).toEqual(["Butter chicken", "Naan"]);
    // Counted stock is taken at once, with a record of why.
    expect(stockOf("naan")).toBe(1);
    expect(rows(sqlite, "SELECT change, reason, ref FROM catalog_stock_movements")).toEqual([{ change: -2, reason: "order", ref: result.order.code }]);
  });

  it("checks the customer's details", async () => {
    expect(await place({ name: "P" })).toMatchObject({ ok: false, field: "name" });
    expect(await place({ phone: "12" })).toMatchObject({ ok: false, field: "phone" });
    expect(await place({ email: "nope" })).toMatchObject({ ok: false, field: "email" });
  });

  it("refuses a card payment when Stripe isn't set up, and delivery when it's off", async () => {
    expect(await place({ payment: "card", email: "p@example.com" })).toMatchObject({ ok: false, field: "payment" });
    expect(await place({ fulfillment: "delivery" })).toMatchObject({ ok: false, field: "fulfillment" });
  });

  it("won't place an order when the price changed since the customer saw it", async () => {
    const result = await place({ expectedTotalMinor: 1795 });
    expect(result).toMatchObject({ ok: false, problem: { key: "ordering.problem.priceChanged", values: { amount: 1845 } } });
  });

  it("keeps to the minimum order and pauses", async () => {
    await tueely.settings.set("ordering.minimumMinor", 5000);
    expect(await place()).toMatchObject({ ok: false, problem: { key: "ordering.problem.minimum" } });
    await tueely.settings.set("ordering.paused", true);
    await tueely.settings.set("ordering.pauseMessage", "Back at 5.");
    expect(await place()).toMatchObject({ ok: false, problem: { key: "ordering.problem.pausedWith", values: { message: "Back at 5." } } });
  });

  it("marks practice orders, which can be deleted together", async () => {
    const result = await place({ name: "Test order" });
    expect(result.ok && result.order.isTest).toBe(true);
    expect(await deleteTestOrders(db)).toBe(1);
    expect(rows(sqlite, "SELECT id FROM ordering_orders")).toEqual([]);
  });

  it("gives the last ones to one customer only", async () => {
    expect((await place({ lines: [{ itemId: "naan", quantity: 3 }] })).ok).toBe(true);
    expect(await place({ lines: [{ itemId: "naan", quantity: 1 }] })).toMatchObject({ ok: false });
    expect(stockOf("naan")).toBe(0);
  });
});

describe("changing orders", () => {
  const placed = async () => {
    const result = await place({ lines: [{ itemId: "naan", quantity: 2 }] });
    if (!result.ok) throw new Error(result.problem.key);
    return result.order;
  };

  it("moves an order along, once, and takes payment in store when it's collected", async () => {
    const { id } = await placed();
    expect(await advanceOrder(db, id, "accepted", "Sam", { delayMinutes: 10 })).toEqual({ ok: true });
    // The same tap from a second screen finds it already moved.
    expect(await advanceOrder(db, id, "accepted", "Ana")).toEqual({ ok: false, problem: { key: "ordering.problem.cantMove" } });
    expect(await advanceOrder(db, id, "completed", "Sam")).toEqual({ ok: false, problem: { key: "ordering.problem.cantMove" } });
    expect((await advanceOrder(db, id, "ready", "Sam")).ok).toBe(true);
    expect((await advanceOrder(db, id, "completed", "Sam")).ok).toBe(true);
    const done = await getOrder(db, id);
    expect(done).toMatchObject({ status: "completed", paidMinor: 700 });
    expect(rows(sqlite, "SELECT kind, method, amount_minor FROM ordering_payments")).toEqual([{ kind: "payment", method: "in_store", amount_minor: 700 }]);
    expect(rows<{ status: string }>(sqlite, "SELECT status FROM ordering_events WHERE order_id = ? ORDER BY id", id).map((row) => row.status)).toEqual(["new", "accepted", "ready", "completed"]);
  });

  it("puts stock back when an order is cancelled, once", async () => {
    const { id } = await placed();
    expect(stockOf("naan")).toBe(1);
    expect(await cancelOrder(db, id, "Customer called", "Sam")).toEqual({ ok: true });
    expect(stockOf("naan")).toBe(3);
    expect(await cancelOrder(db, id, "Again", "Ana")).toEqual({ ok: false, problem: { key: "ordering.problem.notCancellable" } });
    expect(stockOf("naan")).toBe(3);
    expect(await getOrder(db, id)).toMatchObject({ status: "cancelled", cancelReason: "Customer called" });
  });

  it("takes a card payment once, and closes an unpaid checkout once", async () => {
    sqlite.exec("UPDATE catalog_items SET stock_count = 10 WHERE id = 'naan'");
    const { id } = await placed();
    sqlite.prepare("UPDATE ordering_orders SET status = 'pending_payment', payment_method = 'card' WHERE id = ?").run(id);
    expect(await markPaid(db, id, { paymentIntent: "pi_1", sessionId: "cs_1", amountMinor: 700 })).toBe(true);
    expect(await markPaid(db, id, { paymentIntent: "pi_1", sessionId: "cs_1", amountMinor: 700 })).toBe(false);
    expect(await getOrder(db, id)).toMatchObject({ status: "new", paidMinor: 700, stripePayment: "pi_1" });
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM ordering_payments")).toEqual([{ n: 1 }]);
    // Paid, so it doesn't expire.
    expect(await expireOrder(db, id)).toBe(false);

    // An unpaid checkout gives its stock back when it closes, and only once.
    const other = await placed();
    sqlite.prepare("UPDATE ordering_orders SET status = 'pending_payment' WHERE id = ?").run(other.id);
    expect(stockOf("naan")).toBe(6);
    expect(await expireOrder(db, other.id)).toBe(true);
    expect(await expireOrder(db, other.id)).toBe(false);
    expect(stockOf("naan")).toBe(8);
    expect(await getOrder(db, other.id)).toMatchObject({ status: "expired" });
  });

  it("records a refund once, with the lines given back and their stock", async () => {
    const { id, lines } = await placed();
    await advanceOrder(db, id, "accepted", "Sam");
    await advanceOrder(db, id, "ready", "Sam");
    await advanceOrder(db, id, "completed", "Sam");
    const refund = { orderId: id, amountMinor: 350, lines: [{ lineId: lines[0]!.id, quantity: 1 }], method: "cash" as const, reference: "", restock: true, reason: "Burnt", actor: "Sam" };
    expect(await recordRefund(db, refund, 0)).toEqual({ ok: true });
    // A double click sends the same refund again, from the same starting point.
    expect(await recordRefund(db, refund, 0)).toEqual({ ok: false, problem: { key: "ordering.problem.changed" } });
    expect(await getOrder(db, id)).toMatchObject({ refundedMinor: 350, lines: [{ refundedQuantity: 1 }] });
    expect(stockOf("naan")).toBe(2);
    expect(await recordRefund(db, { ...refund, amountMinor: 400, lines: [] }, 350)).toEqual({ ok: false, problem: { key: "ordering.problem.refundAmount", values: { amount: 350 } } });
  });
});

describe("finding an order", () => {
  it("goes by code, name, email or the end of the phone number", async () => {
    // An address can be longer than D1 looks for with LIKE.
    const email = "priya.shah.of.the.long.address@a-department.example.edu";
    const priya = await place({ email });
    await place({ name: "Sam O'Neil", phone: "416-555-0177" });
    if (!priya.ok) throw new Error("not placed");
    const found = async (search: string) => (await listOrders(db, { search })).map((each) => each.customerName);
    expect(await found(priya.order.code.toLowerCase())).toEqual(["Priya Shah"]);
    expect(await found("SHAH")).toEqual(["Priya Shah"]);
    expect(await found(email)).toEqual(["Priya Shah"]);
    expect(await found("555 0177")).toEqual(["Sam O'Neil"]);
    expect(await found("o’neil")).toEqual(["Sam O'Neil"]);
    expect(await found("100%")).toEqual([]);
    expect(await found("")).toHaveLength(2);
  });
});

describe("salesFigures", () => {
  it("counts sales net of refunds, leaving practice orders out", async () => {
    const first = await place({ lines: [{ itemId: "cake", quantity: 2 }] });
    await place({ name: "Test run", lines: [{ itemId: "cake", quantity: 1 }] });
    if (!first.ok) throw new Error(first.problem.key);
    for (const to of ["accepted", "ready", "completed"] as const) await advanceOrder(db, first.order.id, to, "Sam");
    await recordRefund(db, { orderId: first.order.id, amountMinor: 300, lines: [], method: "cash", reference: "", restock: false, reason: "", actor: "Sam" }, 0);
    const figures = await salesFigures(db, "America/Toronto", 30);
    expect(figures).toMatchObject({ orders: 1, salesMinor: 1500, refundedMinor: 300, testOrders: 1 });
    expect(figures.topItems[0]).toMatchObject({ name: "Cake", quantity: 2 });
    expect(figures.today).toMatchObject({ orders: 1, salesMinor: 1500 });
  });
});

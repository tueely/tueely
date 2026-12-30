import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database, StaffMember, TueelyServerContext } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { answerApproval, approvalState, askApproval, checkPayments, collectOrder, discountAmount, getOrder, listApprovals, orderingConfig, placeOrder, recordSale, refundInPerson, type SaleInput } from "./server.js";

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

const cashier: StaffMember = { id: "s1", name: "Sam", email: "sam@example.com", role: "staff", permissions: new Set(["ordering.till"]) };
const manager: StaffMember = { id: "m1", name: "Mona", email: "mona@example.com", role: "manager", permissions: new Set(["ordering.till", "ordering.discounts", "ordering.refunds", "ordering.approvals"]) };

beforeEach(async () => {
  ({ db, sqlite } = testDatabase("catalog", "ordering"));
  ({ tueely } = testContext(
    { site: { name: "Demo Hardware", currency: "KES", locale: "en-KE", timezone: "Africa/Nairobi" }, modules: [catalog({ stock: true }), ordering({ till: true })], admin: true },
    { db },
  ));
  sqlite.exec(`
    INSERT INTO catalog_items (id, name, price_minor, position, stock_count) VALUES ('bulb', 'LED bulb', 250, 1, 1), ('tape', 'Insulation tape', 120, 2, NULL);
  `);
});

const sale = (overrides: Partial<SaleInput> = {}): SaleInput => ({
  clientRef: "sale-0001-abcd",
  lines: [{ itemId: "bulb", quantity: 2 }, { name: "Cut cable", priceMinor: 300, quantity: 1 }],
  discount: null,
  payments: [{ method: "cash", amountMinor: 800, tenderedMinor: 1000 }],
  ...overrides,
});
const record = async (staff: StaffMember, input: SaleInput) => recordSale(tueely, await orderingConfig(tueely), staff, input);

describe("checkPayments and discountAmount", () => {
  it("takes payments that add up exactly, with change from cash", () => {
    expect(checkPayments(800, [{ method: "cash", amountMinor: 800, tenderedMinor: 1000 }])).toMatchObject({ ok: true, changeMinor: 200 });
    expect(checkPayments(800, [{ method: "mobile", amountMinor: 500, reference: "qx12ab" }, { method: "card", amountMinor: 300 }])).toMatchObject({
      ok: true,
      payments: [{ method: "mobile", reference: "QX12AB" }, { method: "card" }],
    });
  });

  it("explains payments that don't", () => {
    expect(checkPayments(800, [])).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.noPayment" } });
    expect(checkPayments(800, [{ method: "cash", amountMinor: 500 }])).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.short", values: { amount: 300 } } });
    expect(checkPayments(800, [{ method: "card", amountMinor: 900 }])).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.over" } });
    expect(checkPayments(800, [{ method: "cash", amountMinor: 800, tenderedMinor: 700 }])).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.tendered" } });
  });

  it("works out a discount, never more than the goods", () => {
    expect(discountAmount(1000, { kind: "percent", value: 1000 })).toBe(100);
    expect(discountAmount(1000, { kind: "amount", value: 2500 })).toBe(1000);
    expect(discountAmount(1000, null)).toBe(0);
  });
});

describe("recordSale", () => {
  it("records a sale with a receipt number and takes the stock, even past zero", async () => {
    const result = await record(cashier, sale());
    expect(result).toMatchObject({ ok: true, receiptNo: 1, changeMinor: 200, totalMinor: 800 });
    if (!result.ok) return;
    expect(await getOrder(db, result.orderId)).toMatchObject({ channel: "counter", status: "completed", paidMinor: 800, staffLabel: "Sam" });
    expect(rows(sqlite, "SELECT method, amount_minor, tendered_minor, change_minor FROM ordering_payments")).toEqual([{ method: "cash", amount_minor: 800, tendered_minor: 1000, change_minor: 200 }]);
    // The goods are in the customer's hand: the count goes below zero rather than refusing the sale.
    expect(rows(sqlite, "SELECT stock_count FROM catalog_items WHERE id = 'bulb'")).toEqual([{ stock_count: -1 }]);
    expect(rows(sqlite, "SELECT reason, ref FROM catalog_stock_movements")).toEqual([{ reason: "sale", ref: "000001" }]);
    // The next sale gets the next number.
    expect(await record(cashier, sale({ clientRef: "sale-0002-abcd" }))).toMatchObject({ ok: true, receiptNo: 2 });
  });

  it("records a sale sent twice once", async () => {
    const first = await record(cashier, sale());
    const again = await record(cashier, sale());
    expect(again).toMatchObject({ ok: true, duplicate: true, receiptNo: 1 });
    expect(first.ok && again.ok && again.orderId === first.orderId).toBe(true);
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM ordering_orders")).toEqual([{ n: 1 }]);
  });

  it("needs a manager to allow a cashier's discount, and logs who did", async () => {
    const discounted = sale({ discount: { kind: "amount", value: 100, reason: "Regular" }, payments: [{ method: "card", amountMinor: 700 }] });
    const refused = { ok: false, problem: { key: "ordering.till.problem.discountNeedsApproval" } };
    expect(await record(cashier, discounted)).toEqual(refused);

    const id = await askApproval(db, cashier, { kind: "discount", ref: discounted.clientRef, amountMinor: 100, detail: "2 × LED bulb" });
    if (!id) throw new Error("ask");
    expect(await listApprovals(db)).toEqual([{ id, kind: "discount", ref: discounted.clientRef, amountMinor: 100, detail: "2 × LED bulb", askedBy: "Sam", createdAt: expect.any(String) }]);
    // Asking isn't being allowed.
    expect(await record(cashier, { ...discounted, approvalId: id })).toEqual(refused);
    expect(await answerApproval(db, manager, id, true)).toBe(true);
    expect(await approvalState(db, id)).toEqual({ state: "allowed", by: "Mona" });
    expect(await listApprovals(db)).toEqual([]);

    // It's for this sale, and for no more than was asked.
    expect(await record(cashier, { ...discounted, clientRef: "sale-0002-abcd", approvalId: id })).toEqual(refused);
    expect(await record(cashier, { ...discounted, discount: { kind: "amount", value: 101 }, payments: [{ method: "card", amountMinor: 699 }], approvalId: id })).toEqual(refused);
    expect(await record(cashier, { ...discounted, approvalId: id })).toMatchObject({ ok: true, totalMinor: 700 });
    expect(rows(sqlite, "SELECT actor, summary FROM core_activity")).toEqual([{ actor: "Mona", summary: expect.stringContaining("for Sam") }]);
    // Once.
    expect(await approvalState(db, id)).toEqual({ state: "gone", by: "" });
  });

  it("takes no for an answer, and forgets a question nobody answered", async () => {
    const ask = { kind: "discount" as const, ref: "sale-0001-abcd", amountMinor: 100, detail: "" };
    const now = Date.parse("2026-12-22T12:00:00.000Z");
    const first = await askApproval(db, cashier, ask, now);
    const second = await askApproval(db, cashier, { ...ask, amountMinor: 150 }, now + 1000);
    if (!first || !second) throw new Error("ask");
    // Asked again for the same sale: only the last question is waiting.
    expect((await listApprovals(db, now + 2000)).map((approval) => approval.id)).toEqual([second]);
    expect(await answerApproval(db, manager, first, true, now + 2000)).toBe(false);
    expect(await answerApproval(db, manager, second, false, now + 2000)).toBe(true);
    expect(await approvalState(db, second, now + 3000)).toEqual({ state: "refused", by: "Mona" });
    expect(await answerApproval(db, manager, second, true, now + 4000)).toBe(false);

    const late = await askApproval(db, cashier, { ...ask, ref: "sale-0003-abcd" }, now);
    if (!late) throw new Error("ask");
    expect(await listApprovals(db, now + 31 * 60_000)).toEqual([]);
    expect(await answerApproval(db, manager, late, true, now + 31 * 60_000)).toBe(false);
    expect(await approvalState(db, late, now + 31 * 60_000)).toEqual({ state: "gone", by: "" });
    // Nothing to ask for.
    expect(await askApproval(db, cashier, { ...ask, amountMinor: 0 })).toBeNull();
    expect(await askApproval(db, cashier, { ...ask, ref: "x" })).toBeNull();
  });

  it("can use what a manager allowed after a sale that didn't go through", async () => {
    const discounted = sale({ discount: { kind: "amount", value: 100 }, payments: [{ method: "card", amountMinor: 1 }] });
    const id = await askApproval(db, cashier, { kind: "discount", ref: discounted.clientRef, amountMinor: 100, detail: "" });
    if (!id) throw new Error("ask");
    await answerApproval(db, manager, id, true);
    expect(await record(cashier, { ...discounted, approvalId: id })).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.short" } });
    expect(await record(cashier, { ...discounted, payments: [{ method: "card", amountMinor: 700 }], approvalId: id })).toMatchObject({ ok: true });
  });

  it("lets a manager give a discount without asking", async () => {
    expect(await record(manager, sale({ discount: { kind: "percent", value: 5000 }, payments: [{ method: "card", amountMinor: 400 }] }))).toMatchObject({ ok: true, totalMinor: 400 });
  });

  it("refuses an empty sale or a line typed in without a price", async () => {
    expect(await record(cashier, sale({ lines: [] }))).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.empty" } });
    expect(await record(cashier, sale({ lines: [{ name: "Something", quantity: 1 }] }))).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.custom" } });
    expect(await record(cashier, sale({ clientRef: "x" }))).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.incomplete" } });
  });
});

describe("collecting and refunding", () => {
  it("takes payment for an online order paid in store, once", async () => {
    const placed = await placeOrder(
      tueely,
      await orderingConfig(tueely),
      { fulfillment: "pickup", when: "asap", address: "", addressDetails: "", name: "Amina", phone: "+1 416 555 0199", email: "", notes: "", tipMinor: 0, payment: "in_store", lines: [{ itemId: "tape", quantity: 2 }], expectedTotalMinor: null },
      { origin: "https://demo.example", guestHash: null, isStripeTest: false },
    );
    if (!placed.ok) throw new Error(placed.problem.key);
    const input = { clientRef: "collect-0001", orderId: placed.order.id, payments: [{ method: "mobile" as const, amountMinor: 240, reference: "abc123" }] };
    expect(await collectOrder(tueely, cashier, input)).toMatchObject({ ok: true, receiptNo: 1 });
    expect(await collectOrder(tueely, cashier, input)).toMatchObject({ ok: true, duplicate: true });
    expect(await collectOrder(tueely, cashier, { ...input, clientRef: "collect-0002" })).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.alreadyPaid" } });
    expect(await getOrder(db, placed.order.id)).toMatchObject({ status: "completed", paidMinor: 240, receiptNo: 1 });
  });

  it("refunds in person, once a manager allows it for a cashier", async () => {
    const result = await record(cashier, sale());
    if (!result.ok) throw new Error("sale");
    const order = await getOrder(db, result.orderId);
    const refund = { orderId: result.orderId, amountMinor: 250, lines: [{ lineId: order!.lines[0]!.id, quantity: 1 }], method: "cash" as const, reference: "", restock: true, reason: "Faulty" };
    expect(await refundInPerson(tueely, cashier, refund)).toEqual({ ok: false, problem: { key: "ordering.till.problem.refundNeedsApproval" } });
    const id = await askApproval(db, cashier, { kind: "refund", ref: result.orderId, amountMinor: 250, detail: "Faulty" });
    if (!id) throw new Error("ask");
    await answerApproval(db, manager, id, true);
    expect(await refundInPerson(tueely, cashier, { ...refund, approvalId: id })).toEqual({ ok: true });
    expect(await refundInPerson(tueely, cashier, { ...refund, approvalId: id })).toEqual({ ok: false, problem: { key: "ordering.till.problem.refundNeedsApproval" } });
    expect(await getOrder(db, result.orderId)).toMatchObject({ refundedMinor: 250 });
    expect(rows(sqlite, "SELECT stock_count FROM catalog_items WHERE id = 'bulb'")).toEqual([{ stock_count: 0 }]);
  });

});

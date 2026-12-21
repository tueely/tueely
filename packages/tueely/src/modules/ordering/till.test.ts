import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database, StaffMember, TueelyServerContext } from "../../server/index.js";
import { pinHash } from "../../server/staff.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { checkPayments, collectOrder, discountAmount, getOrder, orderingConfig, placeOrder, recordSale, refundInPerson, type SaleInput } from "./server.js";

const SECRET = "a-session-secret-that-is-long-enough-for-tests";
let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;
const request = new Request("https://demo.example/till", { headers: { "CF-Connecting-IP": "203.0.113.9" } });

const cashier: StaffMember = { id: "s1", name: "Sam", email: null, role: "staff", method: "pin", permissions: new Set(["ordering.till"]) };
const manager: StaffMember = { ...cashier, id: "m1", name: "Mona", role: "manager", permissions: new Set(["ordering.till", "ordering.discounts", "ordering.refunds"]) };

beforeEach(async () => {
  ({ db, sqlite } = testDatabase("catalog", "ordering"));
  ({ tueely } = testContext(
    { site: { name: "Demo Hardware", currency: "KES", locale: "en-KE", timezone: "Africa/Nairobi" }, modules: [catalog({ stock: true }), ordering({ till: true })], admin: { signIn: ["pin"] } },
    { db, env: { SESSION_SECRET: SECRET } },
  ));
  sqlite.exec(`
    INSERT INTO catalog_items (id, name, price_minor, position, stock_count) VALUES ('bulb', 'LED bulb', 250, 1, 1), ('tape', 'Insulation tape', 120, 2, NULL);
  `);
  sqlite.prepare("INSERT INTO core_staff (id, name, role, pin_hash) VALUES ('m1', 'Mona', 'manager', ?), ('s2', 'Sid', 'staff', ?)").run(await pinHash(SECRET, "4821"), await pinHash(SECRET, "1111"));
});

const sale = (overrides: Partial<SaleInput> = {}): SaleInput => ({
  clientRef: "sale-0001-abcd",
  lines: [{ itemId: "bulb", quantity: 2 }, { name: "Cut cable", priceMinor: 300, quantity: 1 }],
  discount: null,
  payments: [{ method: "cash", amountMinor: 800, tenderedMinor: 1000 }],
  ...overrides,
});
const record = async (staff: StaffMember, input: SaleInput) => recordSale(tueely, await orderingConfig(tueely), request, staff, input);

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

  it("needs a manager's PIN for a cashier's discount, and logs who approved it", async () => {
    const discounted = sale({ discount: { kind: "amount", value: 100, reason: "Regular" }, payments: [{ method: "card", amountMinor: 700 }] });
    expect(await record(cashier, discounted)).toMatchObject({ ok: false, needsApproval: true, problem: { key: "ordering.till.problem.discountNeedsPin" } });
    expect(await record(cashier, { ...discounted, approvalPin: "9999" })).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.approval.wrongPin" } });
    expect(await record(cashier, { ...discounted, approvalPin: "1111" })).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.approval.notAllowed" } });
    expect(await record(cashier, { ...discounted, approvalPin: "4821" })).toMatchObject({ ok: true, totalMinor: 700 });
    expect(rows(sqlite, "SELECT actor, summary FROM core_activity")).toEqual([{ actor: "Mona", summary: expect.stringContaining("for Sam") }]);
  });

  it("lets a manager give a discount without a PIN", async () => {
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

  it("refunds in person, with a manager's PIN for a cashier", async () => {
    const result = await record(cashier, sale());
    if (!result.ok) throw new Error("sale");
    const order = await getOrder(db, result.orderId);
    const refund = { orderId: result.orderId, amountMinor: 250, lines: [{ lineId: order!.lines[0]!.id, quantity: 1 }], method: "cash" as const, reference: "", restock: true, reason: "Faulty" };
    expect(await refundInPerson(tueely, request, cashier, refund)).toMatchObject({ ok: false, needsApproval: true });
    expect(await refundInPerson(tueely, request, cashier, { ...refund, approvalPin: "4821" })).toEqual({ ok: true });
    expect(await getOrder(db, result.orderId)).toMatchObject({ refundedMinor: 250 });
    expect(rows(sqlite, "SELECT stock_count FROM catalog_items WHERE id = 'bulb'")).toEqual([{ stock_count: 0 }]);
  });

  it("stops PIN guesses after too many from one place", async () => {
    const discounted = sale({ discount: { kind: "amount", value: 100 }, payments: [{ method: "card", amountMinor: 700 }] });
    for (let attempt = 0; attempt < 8; attempt++) await record(cashier, { ...discounted, approvalPin: "0000" });
    expect(await record(cashier, { ...discounted, approvalPin: "4821" })).toMatchObject({ ok: false, problem: { key: "ordering.till.problem.approval.tooMany" } });
  });
});

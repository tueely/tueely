// The till: selling over the counter, taking payment for online orders
// paid in store, and refunds. It writes the same tables as the website, so
// a sale here lowers the stock the website shows at once.
import { localeRegion, normalizePhone } from "../../core/index.js";
import type { Statement, StaffMember, TueelyServerContext } from "../../server/index.js";
import { activityStatement, newId, randomToken } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";
import { getOrderableItems, priceChoices, takeStock, type ChosenOption } from "../catalog/server.js";
import { returnApproval, spendApproval } from "./approvals.js";
import type { OrderingConfig } from "./config.js";
import { getOrder, isPracticeName, orderCode, recordRefund, receiptLabel, withLines, type OrderRow, type OrderWithLines, type PaymentMethod, type Problem } from "./orders.js";
import { computeTotals } from "./pricing.js";
import { ACTIVE_STATUSES } from "./status.js";

export type TillMethod = "cash" | "card" | "mobile";
export const TILL_METHODS: readonly TillMethod[] = ["cash", "card", "mobile"];

export interface TillPaymentInput {
  readonly method: TillMethod;
  readonly amountMinor: number;
  /** Cash: what the customer handed over. */
  readonly tenderedMinor?: number | null;
  /** A mobile money code or a card terminal's reference. */
  readonly reference?: string;
}

export interface TillLineInput {
  /** A catalog item, or none for something typed in. */
  readonly itemId?: string;
  readonly name?: string;
  readonly priceMinor?: number;
  readonly quantity: number;
  readonly optionIds?: readonly string[];
}

export interface SaleInput {
  /** The till's own id for the sale, so sending it twice records it once. */
  readonly clientRef: string;
  readonly lines: readonly TillLineInput[];
  /** "percent" is in hundredths: 1000 is 10%. */
  readonly discount: { readonly kind: "amount" | "percent"; readonly value: number; readonly reason?: string } | null;
  readonly customerName?: string;
  readonly customerPhone?: string;
  readonly payments: readonly TillPaymentInput[];
  /** What a manager allowed, when the cashier can't give the discount. See approvals.ts. */
  readonly approvalId?: string;
}

export type SaleResult =
  | { readonly ok: true; readonly orderId: string; readonly token: string; readonly receiptNo: number; readonly changeMinor: number; readonly totalMinor: number; readonly duplicate?: boolean }
  | { readonly ok: false; readonly problem: Problem };

const CLIENT_REF = /^[A-Za-z0-9_-]{8,64}$/;
const NEXT_RECEIPT = "(SELECT COALESCE(MAX(receipt_no), 0) + 1 FROM ordering_orders)";

interface CheckedPayment {
  readonly method: TillMethod;
  readonly amountMinor: number;
  readonly tenderedMinor: number | null;
  readonly changeMinor: number;
  readonly reference: string | null;
}

/** Payments that add up to the total exactly. Cash can be more, with change. */
export function checkPayments(totalMinor: number, input: readonly TillPaymentInput[]): { ok: true; payments: CheckedPayment[]; changeMinor: number } | { ok: false; problem: Problem } {
  if (totalMinor === 0) return { ok: true, payments: [], changeMinor: 0 };
  const list = input.slice(0, 6);
  if (list.length === 0) return { ok: false, problem: { key: "ordering.till.problem.noPayment" } };
  const payments: CheckedPayment[] = [];
  for (const payment of list) {
    if (!TILL_METHODS.includes(payment.method)) return { ok: false, problem: { key: "ordering.till.problem.method" } };
    const amount = Math.round(Number(payment.amountMinor));
    if (!Number.isInteger(amount) || amount <= 0) return { ok: false, problem: { key: "ordering.till.problem.amount" } };
    let tendered: number | null = null;
    let change = 0;
    if (payment.method === "cash" && payment.tenderedMinor !== undefined && payment.tenderedMinor !== null) {
      tendered = Math.round(Number(payment.tenderedMinor));
      if (!Number.isInteger(tendered) || tendered < amount) return { ok: false, problem: { key: "ordering.till.problem.tendered" } };
      change = tendered - amount;
    }
    const reference = String(payment.reference ?? "").trim().slice(0, 40);
    payments.push({ method: payment.method, amountMinor: amount, tenderedMinor: tendered, changeMinor: change, reference: reference ? (payment.method === "mobile" ? reference.toUpperCase() : reference) : null });
  }
  const paid = payments.reduce((sum, payment) => sum + payment.amountMinor, 0);
  if (paid < totalMinor) return { ok: false, problem: { key: "ordering.till.problem.short", values: { amount: totalMinor - paid } } };
  if (paid > totalMinor) return { ok: false, problem: { key: "ordering.till.problem.over", values: { amount: paid - totalMinor } } };
  return { ok: true, payments, changeMinor: payments.reduce((sum, payment) => sum + payment.changeMinor, 0) };
}

/** The discount in money: an amount, or a percentage of the subtotal. Never more than the subtotal. */
export function discountAmount(subtotalMinor: number, discount: SaleInput["discount"]): number {
  if (!discount || !Number.isFinite(discount.value) || discount.value <= 0) return 0;
  const amount = discount.kind === "percent" ? Math.round((subtotalMinor * Math.min(discount.value, 10_000)) / 10_000) : Math.round(discount.value);
  return Math.min(Math.max(0, amount), subtotalMinor);
}

function paymentStatements(tueely: TueelyServerContext, orderRef: { sql: string; values: readonly unknown[] }, payments: readonly CheckedPayment[], staffLabel: string, stamp: string): Statement[] {
  const base = orderRef.values.length;
  return payments.map((payment) =>
    tueely.db
      .prepare(
        "INSERT INTO ordering_payments (id, order_id, kind, method, amount_minor, tendered_minor, change_minor, reference, staff_label, created_at) " +
          `SELECT ?${base + 1}, id, 'payment', ?${base + 2}, ?${base + 3}, ?${base + 4}, ?${base + 5}, ?${base + 6}, ?${base + 7}, ?${base + 8} FROM ordering_orders WHERE ${orderRef.sql}`,
      )
      .bind(...orderRef.values, newId(), payment.method, payment.amountMinor, payment.tenderedMinor, payment.changeMinor, payment.reference, staffLabel, stamp),
  );
}

async function existingSale(tueely: TueelyServerContext, clientRef: string) {
  return tueely.db
    .prepare("SELECT id, token, receipt_no, total_minor FROM ordering_orders WHERE client_ref = ?")
    .bind(clientRef)
    .first<{ id: string; token: string; receipt_no: number; total_minor: number }>();
}

/**
 * A sale over the counter: priced from the catalog, paid in full, given a
 * receipt number. The goods are in the customer's hand, so the sale stands
 * even when the stock count says there were none left.
 */
export async function recordSale(tueely: TueelyServerContext, config: OrderingConfig, staff: StaffMember, input: SaleInput): Promise<SaleResult> {
  const { db, site } = tueely;
  const { currency, locale } = site.site;
  if (!CLIENT_REF.test(input.clientRef)) return { ok: false, problem: { key: "ordering.till.problem.incomplete" } };
  const done = await existingSale(tueely, input.clientRef);
  if (done) return { ok: true, orderId: done.id, token: done.token, receiptNo: done.receipt_no, changeMinor: 0, totalMinor: done.total_minor, duplicate: true };

  const raw = input.lines.slice(0, 200);
  if (raw.length === 0) return { ok: false, problem: { key: "ordering.till.problem.empty" } };
  const items = await getOrderableItems(db, raw.flatMap((line) => (line.itemId ? [line.itemId] : [])));
  const lines: Array<{ itemId: string | null; name: string; options: readonly ChosenOption[]; unitPriceMinor: number; quantity: number; isTaxable: boolean; costMinor: number | null; binLocation: string | null }> = [];
  for (const line of raw) {
    const quantity = Math.floor(Number(line.quantity));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000) return { ok: false, problem: { key: "ordering.till.problem.quantity" } };
    if (line.itemId) {
      const item = items.get(line.itemId);
      if (!item || item.isArchived) return { ok: false, problem: { key: "ordering.till.problem.gone" } };
      const priced = priceChoices(item.priceMinor, item.groups, line.optionIds ?? []);
      if (!priced.ok) return { ok: false, problem: { key: `ordering.problem.${priced.problem}`, values: { name: item.name, group: priced.group ?? "" } } };
      lines.push({ itemId: item.id, name: item.name, options: priced.chosen, unitPriceMinor: priced.unitPriceMinor, quantity, isTaxable: item.isTaxable, costMinor: item.costMinor, binLocation: item.binLocation });
    } else {
      const name = String(line.name ?? "").trim().slice(0, 120);
      const price = Math.round(Number(line.priceMinor));
      if (!name || !Number.isInteger(price) || price < 0) return { ok: false, problem: { key: "ordering.till.problem.custom" } };
      lines.push({ itemId: null, name, options: [], unitPriceMinor: price, quantity, isTaxable: true, costMinor: null, binLocation: null });
    }
  }

  const subtotal = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const discount = discountAmount(subtotal, input.discount);
  const totals = computeTotals({ lines, pricing: { ...config.pricing, tips: false, delivery: null }, distanceKm: null, isDelivery: false, discountMinor: discount });
  const checked = checkPayments(totals.totalMinor, input.payments);
  if (!checked.ok) return checked;

  const customerName = String(input.customerName ?? "").trim().slice(0, 80);
  const typedPhone = String(input.customerPhone ?? "").trim();
  const customerPhone = typedPhone ? normalizePhone(typedPhone, localeRegion(locale)) : null;
  if (typedPhone && !customerPhone) return { ok: false, problem: { key: "ordering.till.problem.phone" } };

  const needsApproval = discount > 0 && !staff.permissions.has("ordering.discounts");
  const approver = needsApproval && input.approvalId ? await spendApproval(db, input.approvalId, { kind: "discount", ref: input.clientRef, amountMinor: discount }) : null;
  if (needsApproval && !approver) return { ok: false, problem: { key: "ordering.till.problem.discountNeedsApproval" } };

  const id = newId();
  const token = randomToken(18);
  const stamp = new Date().toISOString();
  const reason = String(input.discount?.reason ?? "").trim().slice(0, 120) || null;
  const statements: Statement[] = [
    ...lines.map((line, position) =>
      db
        .prepare(
          "INSERT INTO ordering_order_lines (id, order_id, item_id, name, options, unit_price_minor, quantity, line_total_minor, is_taxable, cost_minor, bin_location, is_picked, position) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
        )
        .bind(newId(), id, line.itemId, line.name, JSON.stringify(line.options), line.unitPriceMinor, line.quantity, line.unitPriceMinor * line.quantity, line.isTaxable ? 1 : 0, line.costMinor, line.binLocation, position),
    ),
    ...paymentStatements(tueely, { sql: "id = ?1", values: [id] }, checked.payments, staff.name, stamp),
    db.prepare("INSERT INTO ordering_events (order_id, status, note, actor, created_at) VALUES (?, 'completed', 'till', ?, ?)").bind(id, staff.name, stamp),
  ];
  if (discount > 0) {
    const values = { amount: formatPrice(discount, currency, locale), total: formatPrice(subtotal, currency, locale), cashier: staff.name };
    statements.push(
      activityStatement(db, {
        actor: approver ?? staff.name,
        module: "ordering",
        summary: approver ? site.t("ordering.activity.discountApproved", values) : site.t("ordering.activity.discount", { ...values, reason: reason ? `: ${reason}` : "" }),
      }),
    );
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const code = orderCode("S", 6);
    try {
      const [inserted] = await db.batch([
        db
          .prepare(
            "INSERT INTO ordering_orders (id, code, token, channel, status, fulfillment, customer_name, customer_phone, subtotal_minor, discount_minor, discount_reason, " +
              "tax_minor, tax_included, total_minor, paid_minor, payment_method, client_ref, receipt_no, staff_label, is_test, created_at, updated_at, paid_at, completed_at) " +
              `VALUES (?1, ?2, ?3, 'counter', 'completed', 'counter', ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11, 'counter', ?12, ${NEXT_RECEIPT}, ?13, ?14, ?15, ?15, ?15, ?15) RETURNING receipt_no`,
          )
          .bind(id, code, token, customerName, customerPhone, totals.subtotalMinor, totals.discountMinor, reason, totals.taxMinor, totals.taxIncluded ? 1 : 0, totals.totalMinor, input.clientRef, staff.name, isPracticeName(customerName) ? 1 : 0, stamp),
        ...statements,
      ]);
      const receiptNo = (inserted?.results[0] as { receipt_no: number } | undefined)?.receipt_no ?? 0;
      const stock = lines.flatMap((line) => (line.itemId ? [{ itemId: line.itemId, quantity: line.quantity }] : []));
      await takeStock(db, stock, { reason: "sale", allowNegative: true, ref: receiptLabel(receiptNo), actor: staff.name });
      return { ok: true, orderId: id, token, receiptNo, changeMinor: checked.changeMinor, totalMinor: totals.totalMinor };
    } catch (error) {
      if (!String(error).includes("UNIQUE")) {
        if (approver && input.approvalId) await returnApproval(db, input.approvalId);
        throw error;
      }
      const duplicate = await existingSale(tueely, input.clientRef);
      if (duplicate) return { ok: true, orderId: duplicate.id, token: duplicate.token, receiptNo: duplicate.receipt_no, changeMinor: 0, totalMinor: duplicate.total_minor, duplicate: true };
      // Otherwise the code clashed, or two tills took the same receipt number: again.
    }
  }
  if (approver && input.approvalId) await returnApproval(db, input.approvalId);
  return { ok: false, problem: { key: "ordering.till.problem.notSaved" } };
}

/** Online orders to be paid in store, ready ones first. */
export async function listCollectable(tueely: TueelyServerContext): Promise<OrderWithLines[]> {
  const { results } = await tueely.db
    .prepare(
      `SELECT * FROM ordering_orders WHERE channel = 'online' AND payment_method = 'in_store' AND paid_minor = 0 AND status IN (${ACTIVE_STATUSES.map((status) => `'${status}'`).join(", ")}) ` +
        "ORDER BY CASE status WHEN 'ready' THEN 0 ELSE 1 END, promised_at LIMIT 100",
    )
    .all<OrderRow>();
  return withLines(tueely.db, results);
}

/** Takes payment at the till for an online order paid in store: it's collected, and gets a receipt number. */
export async function collectOrder(tueely: TueelyServerContext, staff: StaffMember, input: { clientRef: string; orderId: string; payments: readonly TillPaymentInput[] }): Promise<SaleResult> {
  const { db } = tueely;
  if (!CLIENT_REF.test(input.clientRef)) return { ok: false, problem: { key: "ordering.till.problem.incomplete" } };
  const order = await getOrder(db, input.orderId);
  if (!order || order.channel !== "online") return { ok: false, problem: { key: "ordering.problem.notFound" } };
  const mine = await existingSale(tueely, input.clientRef);
  if (mine && mine.id === order.id) return { ok: true, orderId: order.id, token: order.token, receiptNo: mine.receipt_no, changeMinor: 0, totalMinor: order.totalMinor, duplicate: true };
  if (order.status === "cancelled" || order.status === "expired") return { ok: false, problem: { key: "ordering.till.problem.cancelled", values: { code: order.code } } };
  if (order.paidMinor > 0) return { ok: false, problem: { key: "ordering.till.problem.alreadyPaid", values: { code: order.code } } };
  const checked = checkPayments(order.totalMinor, input.payments);
  if (!checked.ok) return checked;

  const op = randomToken(12);
  const stamp = new Date().toISOString();
  const guard = "id = ?1 AND op_ref = ?2";
  const [claimed] = await db.batch([
    db
      .prepare(
        `UPDATE ordering_orders SET status = 'completed', paid_minor = total_minor, paid_at = ?3, completed_at = ?3, updated_at = ?3, receipt_no = ${NEXT_RECEIPT}, ` +
          `staff_label = ?4, client_ref = ?5, op_ref = ?2 WHERE id = ?1 AND channel = 'online' AND paid_minor = 0 AND status IN (${ACTIVE_STATUSES.map((status) => `'${status}'`).join(", ")}) RETURNING receipt_no`,
      )
      .bind(order.id, op, stamp, staff.name, input.clientRef),
    ...paymentStatements(tueely, { sql: guard, values: [order.id, op] }, checked.payments, staff.name, stamp),
    db.prepare(`UPDATE ordering_order_lines SET is_picked = 1 WHERE order_id = ?1 AND EXISTS (SELECT 1 FROM ordering_orders WHERE ${guard})`).bind(order.id, op),
    db
      .prepare(`INSERT INTO ordering_events (order_id, status, note, actor, created_at) SELECT ?1, 'completed', 'collected', ?3, ?4 WHERE EXISTS (SELECT 1 FROM ordering_orders WHERE ${guard})`)
      .bind(order.id, op, staff.name, stamp),
  ]);
  const receiptNo = (claimed?.results[0] as { receipt_no: number } | undefined)?.receipt_no;
  if (receiptNo === undefined) return { ok: false, problem: { key: "ordering.till.problem.changed", values: { code: order.code } } };
  return { ok: true, orderId: order.id, token: order.token, receiptNo, changeMinor: checked.changeMinor, totalMinor: order.totalMinor };
}

export interface TillRefundInput {
  readonly orderId: string;
  readonly amountMinor: number;
  readonly lines: ReadonlyArray<{ readonly lineId: string; readonly quantity: number }>;
  readonly method: PaymentMethod;
  readonly reference: string;
  readonly restock: boolean;
  readonly reason: string;
  /** What a manager allowed, when the cashier can't give refunds. See approvals.ts. */
  readonly approvalId?: string;
}

/** Money given back in person. A cashier without the refunds permission needs a manager to allow it. */
export async function refundInPerson(tueely: TueelyServerContext, staff: StaffMember, input: TillRefundInput): Promise<{ ok: true } | { ok: false; problem: Problem }> {
  const { db, site } = tueely;
  const { currency, locale } = site.site;
  if (!(["cash", "card", "mobile"] as readonly string[]).includes(input.method)) return { ok: false, problem: { key: "ordering.till.problem.method" } };
  const order = await getOrder(db, input.orderId);
  if (!order || order.paidMinor === 0) return { ok: false, problem: { key: "ordering.till.problem.notPaid" } };
  const needsApproval = !staff.permissions.has("ordering.refunds");
  const approver = needsApproval && input.approvalId ? await spendApproval(db, input.approvalId, { kind: "refund", ref: order.id, amountMinor: input.amountMinor }) : null;
  if (needsApproval && !approver) return { ok: false, problem: { key: "ordering.till.problem.refundNeedsApproval" } };
  const result = await recordRefund(db, { ...input, actor: staff.name }, order.refundedMinor);
  if (!result.ok) {
    if (approver && input.approvalId) await returnApproval(db, input.approvalId);
    return result;
  }
  const label = order.receiptNo !== null ? receiptLabel(order.receiptNo) : order.code;
  await activityStatement(db, {
    actor: approver ?? staff.name,
    module: "ordering",
    summary: site.t(approver ? "ordering.activity.refundApproved" : "ordering.activity.refund", { amount: formatPrice(input.amountMinor, currency, locale), order: label, cashier: staff.name }),
  }).run();
  return { ok: true };
}

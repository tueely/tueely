import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { getOrder, releaseCheckout, settleStalePayments, settleStalePaymentsLater } from "./server.js";

const KEY = "sk_test_payments0123456789";
const NOW = Date.parse("2026-12-22T18:00:00.000Z");
const LONG_AGO = "2026-12-22T16:00:00.000Z";
const JUST_NOW = "2026-12-22T17:50:00.000Z";

/** What Stripe answers for each checkout, and every call made to it. */
function fakeStripe() {
  const calls: string[] = [];
  const session = (id: string, fields: object) => ({ id, url: null, payment_intent: null, amount_total: 1500, metadata: {}, livemode: false, ...fields });
  const answers: Record<string, [number, object]> = {
    "GET /checkout/sessions/cs_open": [200, session("cs_open", { status: "open", payment_status: "unpaid" })],
    "POST /checkout/sessions/cs_open/expire": [200, session("cs_open", { status: "expired", payment_status: "unpaid" })],
    "GET /checkout/sessions/cs_paid": [200, session("cs_paid", { status: "complete", payment_status: "paid", payment_intent: "pi_9", amount_total: 1500 })],
    "GET /checkout/sessions/cs_gone": [404, { error: { message: "No such checkout.session: cs_gone" } }],
    "GET /checkout/sessions/cs_down": [500, { error: { message: "Something went wrong" } }],
  };
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const call = `${init.method} ${new URL(input).pathname.replace(/^\/v1/, "")}`;
    calls.push(call);
    const [status, body] = answers[call] ?? [500, { error: { message: `unexpected ${call}` } }];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  return calls;
}

describe("closing card checkouts nobody finished", () => {
  let db: Database;
  let sqlite: DatabaseSync;

  beforeEach(() => {
    ({ db, sqlite } = testDatabase("catalog", "ordering"));
    const order = (id: string, session: string | null, createdAt: string) =>
      `('${id}', 'A-${id}', 'token-token-token-${id}', 'online', 'pending_payment', 'pickup', 'Priya', 1500, 1500, 'card', ${session ? `'${session}'` : "NULL"}, '${createdAt}', '${createdAt}')`;
    sqlite.exec(`
      INSERT INTO ordering_orders (id, code, token, channel, status, fulfillment, customer_name, subtotal_minor, total_minor, payment_method, stripe_session, created_at, updated_at)
      VALUES ${[order("o1", "cs_open", LONG_AGO), order("o2", "cs_paid", LONG_AGO), order("o3", "cs_gone", LONG_AGO), order("o4", "cs_down", LONG_AGO), order("o5", null, LONG_AGO), order("o6", "cs_new", JUST_NOW)].join(", ")};
    `);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const setUp = (env: Record<string, unknown> = { STRIPE_SECRET_KEY: KEY }) => testContext({ site: { name: "Demo" }, modules: [catalog(), ordering()] }, { db, env });
  const statuses = async () => Object.fromEntries(await Promise.all(["o1", "o2", "o3", "o4", "o5", "o6"].map(async (id) => [id, (await getOrder(db, id))?.status])));

  it("closes those past their time, on Stripe first, and marks paid the one Stripe was paid for", async () => {
    const calls = fakeStripe();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { tueely } = setUp();

    expect(await settleStalePayments(tueely, NOW)).toBe(3);
    expect(await statuses()).toEqual({
      o1: "expired", // open on Stripe: closed there, then here
      o2: "new", // paid after all: on the board now
      o3: "expired", // no such checkout on this account
      o4: "pending_payment", // Stripe couldn't be asked: left for next time
      o5: "expired", // never reached Stripe
      o6: "pending_payment", // still in its time
    });
    expect(await getOrder(db, "o2")).toMatchObject({ paidMinor: 1500, stripePayment: "pi_9" });
    expect(calls).toEqual(["GET /checkout/sessions/cs_open", "POST /checkout/sessions/cs_open/expire", "GET /checkout/sessions/cs_paid", "GET /checkout/sessions/cs_gone", "GET /checkout/sessions/cs_down"]);
    expect(rows(sqlite, "SELECT actor FROM ordering_events WHERE order_id = 'o1'")).toEqual([{ actor: "stripe" }]);
  });

  it("does nothing without a Stripe key", async () => {
    const calls = fakeStripe();
    const { tueely } = setUp({});
    expect(await settleStalePayments(tueely, NOW)).toBe(0);
    expect(calls).toEqual([]);
    expect((await getOrder(db, "o5"))?.status).toBe("pending_payment");
  });

  it("checks after the response, at most every five minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const calls = fakeStripe();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const first = setUp();
    settleStalePaymentsLater(first.tueely);
    await Promise.all(first.waited);
    expect(calls.length).toBe(5);

    const second = setUp();
    settleStalePaymentsLater(second.tueely);
    await Promise.all(second.waited);
    expect(calls.length).toBe(5);

    vi.setSystemTime(NOW + 6 * 60_000);
    const later = setUp();
    settleStalePaymentsLater(later.tueely);
    await Promise.all(later.waited);
    expect(calls.length).toBe(6); // only the one Stripe couldn't answer is left

    const none = setUp({});
    settleStalePaymentsLater(none.tueely);
    expect(none.waited).toEqual([]);
  });

  it("closes the checkout a customer came back from, with them as the one who closed it", async () => {
    fakeStripe();
    const { tueely } = setUp();
    expect(await releaseCheckout(tueely, { id: "o6", stripeSession: "cs_open", totalMinor: 1500 }, "customer")).toBe(true);
    expect(rows(sqlite, "SELECT status, actor FROM ordering_events WHERE order_id = 'o6'")).toEqual([{ status: "expired", actor: "customer" }]);
    expect(await releaseCheckout(tueely, { id: "o2", stripeSession: "cs_paid", totalMinor: 1500 }, "customer")).toBe(false);
    expect((await getOrder(db, "o2"))?.status).toBe("new");
  });
});

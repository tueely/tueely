import type { DatabaseSync } from "node:sqlite";
import type { ActionFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { hmac, type Database } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { action as webhook } from "./routes/api-stripe-webhook.js";
import { getOrder, stripeForm, stripeKeys, verifyStripeSignature } from "./server.js";

const SECRET = "whsec_test_secret_for_the_webhook";

async function signed(body: string, at = Date.now(), secret = SECRET) {
  const t = Math.floor(at / 1000);
  return `t=${t},v1=${await hmac(secret, `${t}.${body}`)}`;
}

describe("stripeKeys", () => {
  it("only believes keys that look like Stripe's, and spots test keys", () => {
    expect(stripeKeys({ STRIPE_SECRET_KEY: "sk_test_51abcdefghijkl", STRIPE_WEBHOOK_SECRET: SECRET })).toEqual({ secretKey: "sk_test_51abcdefghijkl", webhookSecret: SECRET, isTest: true });
    expect(stripeKeys({ STRIPE_SECRET_KEY: "pk_live_51abcdefghijkl", STRIPE_WEBHOOK_SECRET: "nope" })).toEqual({ secretKey: null, webhookSecret: null, isTest: false });
  });

  it("takes no real money on the test site", () => {
    const kind = ["sk", "live"].join("_");
    const keys = (secret: string, SITE_ENV?: string) => stripeKeys({ STRIPE_SECRET_KEY: secret, ...(SITE_ENV ? { SITE_ENV } : {}) }).secretKey;
    expect(keys(`${kind}_51abcdefghijkl`)).toBe(`${kind}_51abcdefghijkl`);
    expect(keys(`${kind}_51abcdefghijkl`, "dev")).toBeNull();
    expect(keys("sk_test_51abcdefghijkl", "dev")).toBe("sk_test_51abcdefghijkl");
  });
});

describe("stripeForm", () => {
  it("writes nested fields the way Stripe reads them", () => {
    const form = stripeForm({ mode: "payment", skip: undefined, metadata: { order_id: "o1" }, line_items: [{ quantity: 2, price_data: { currency: "cad", unit_amount: 650 } }] });
    expect([...form]).toEqual([
      ["mode", "payment"],
      ["metadata[order_id]", "o1"],
      ["line_items[0][quantity]", "2"],
      ["line_items[0][price_data][currency]", "cad"],
      ["line_items[0][price_data][unit_amount]", "650"],
    ]);
  });
});

describe("verifyStripeSignature", () => {
  const body = '{"id":"evt_1"}';

  it("accepts a fresh signature made with the secret", async () => {
    expect(await verifyStripeSignature(body, await signed(body), SECRET)).toBe(true);
  });

  it("refuses another secret, another body, an old one, or none", async () => {
    expect(await verifyStripeSignature(body, await signed(body, Date.now(), "whsec_other"), SECRET)).toBe(false);
    expect(await verifyStripeSignature('{"id":"evt_2"}', await signed(body), SECRET)).toBe(false);
    expect(await verifyStripeSignature(body, await signed(body, Date.now() - 10 * 60_000), SECRET)).toBe(false);
    expect(await verifyStripeSignature(body, null, SECRET)).toBe(false);
    expect(await verifyStripeSignature(body, await signed(body), null)).toBe(false);
  });
});

describe("the Stripe webhook", () => {
  let db: Database;
  let sqlite: DatabaseSync;
  let context: ReturnType<typeof testContext>["context"];

  beforeEach(() => {
    ({ db, sqlite } = testDatabase("catalog", "ordering"));
    ({ context } = testContext({ site: { name: "Demo" }, modules: [catalog(), ordering()] }, { db, env: { STRIPE_WEBHOOK_SECRET: SECRET } }));
    sqlite.exec(`
      INSERT INTO ordering_orders (id, code, token, channel, status, fulfillment, customer_name, subtotal_minor, total_minor, payment_method, created_at, updated_at)
      VALUES ('o1', 'A-2345', 'token-token-token-1', 'online', 'pending_payment', 'pickup', 'Priya', 1500, 1500, 'card', '2026-12-22T17:00:00.000Z', '2026-12-22T17:00:00.000Z'),
             ('o2', 'A-2346', 'token-token-token-2', 'online', 'expired', 'pickup', 'Ali', 900, 900, 'card', '2026-12-22T17:00:00.000Z', '2026-12-22T17:00:00.000Z');
    `);
  });

  const send = async (event: object, signature?: string) => {
    const body = JSON.stringify(event);
    const request = new Request("https://demo.example/api/stripe/webhook", { method: "POST", body, headers: { "Stripe-Signature": signature ?? (await signed(body)) } });
    return (await webhook({ context, request, params: {} } as unknown as ActionFunctionArgs)) as Response;
  };
  const paid = (id: string, orderId: string) => ({
    id,
    type: "checkout.session.completed",
    data: { object: { id: "cs_1", payment_status: "paid", payment_intent: "pi_1", amount_total: 1500, metadata: { order_id: orderId } } },
  });

  it("marks the order paid, once per event", async () => {
    expect((await send(paid("evt_1", "o1"))).status).toBe(200);
    expect(await getOrder(db, "o1")).toMatchObject({ status: "new", paidMinor: 1500, stripePayment: "pi_1" });
    expect(await (await send(paid("evt_1", "o1"))).text()).toBe("Already handled");
  });

  it("refuses an unsigned call", async () => {
    expect((await send(paid("evt_1", "o1"), "t=1,v1=00")).status).toBe(400);
    expect(await getOrder(db, "o1")).toMatchObject({ status: "pending_payment" });
  });

  it("closes an expired checkout", async () => {
    await send({ id: "evt_2", type: "checkout.session.expired", data: { object: { id: "cs_1", metadata: { order_id: "o1" } } } });
    expect(await getOrder(db, "o1")).toMatchObject({ status: "expired" });
  });

  it("tells staff when money came in for an order that had already closed", async () => {
    await send(paid("evt_3", "o2"));
    expect(await getOrder(db, "o2")).toMatchObject({ status: "expired", paidMinor: 0 });
    expect(rows(sqlite, "SELECT actor, summary FROM core_activity")).toEqual([{ actor: "stripe", summary: expect.stringContaining("A-2346") }]);
  });
});

// Stripe, over its REST API with fetch: no SDK, so it runs on Workers.
// Customers pay on Stripe's own Checkout page; a webhook confirms it.
// The keys are secrets: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.
import { siteEnv } from "../../core/index.js";
import { hmac, safeEqual } from "../../server/index.js";

const API = "https://api.stripe.com/v1";
const VERSION = "2024-06-20";

export interface StripeKeys {
  /** sk_live_… or sk_test_…, or a restricted rk_ key. null when not set, and for a live one on the test site: nobody pays for real there. */
  readonly secretKey: string | null;
  readonly webhookSecret: string | null;
  /** Test keys: orders are marked as tests and left out of sales. */
  readonly isTest: boolean;
}

export function stripeKeys(env: Readonly<Record<string, unknown>>): StripeKeys {
  const takes = siteEnv(env) === "dev" ? /^(sk|rk)_test_\w{10,}$/ : /^(sk|rk)_(live|test)_\w{10,}$/;
  const secret = typeof env.STRIPE_SECRET_KEY === "string" && takes.test(env.STRIPE_SECRET_KEY) ? env.STRIPE_SECRET_KEY : null;
  const webhook = typeof env.STRIPE_WEBHOOK_SECRET === "string" && env.STRIPE_WEBHOOK_SECRET.startsWith("whsec_") ? env.STRIPE_WEBHOOK_SECRET : null;
  return { secretKey: secret, webhookSecret: webhook, isTest: secret !== null && secret.includes("_test_") };
}

/** Stripe's nested form fields: line_items[0][price_data][currency]=cad. */
export function stripeForm(params: Readonly<Record<string, unknown>>, prefix = "", out = new URLSearchParams()): URLSearchParams {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((entry: unknown, index) => {
        if (typeof entry === "object" && entry !== null) stripeForm(entry as Record<string, unknown>, `${name}[${index}]`, out);
        else out.append(`${name}[${index}]`, String(entry));
      });
    } else if (typeof value === "object") {
      stripeForm(value as Record<string, unknown>, name, out);
    } else {
      out.append(name, String(value));
    }
  }
  return out;
}

/** Stripe answered with an error. `status` is its HTTP status: 404 when there's no such object on this account. */
export class StripeError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "StripeError";
  }
}

async function call<T>(keys: StripeKeys, method: "GET" | "POST", path: string, params?: Readonly<Record<string, unknown>>, idempotencyKey?: string): Promise<T> {
  if (!keys.secretKey) throw new Error("Stripe isn't set up: STRIPE_SECRET_KEY is missing.");
  const headers: Record<string, string> = { Authorization: `Bearer ${keys.secretKey}`, "Stripe-Version": VERSION };
  let url = `${API}${path}`;
  let body: string | undefined;
  if (method === "POST") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = stripeForm(params ?? {}).toString();
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  } else if (params) {
    url += `?${stripeForm(params).toString()}`;
  }
  const response = await fetch(url, { method, headers, body });
  const json = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok) throw new StripeError(`Stripe ${path} ${response.status}: ${json.error?.message ?? "unknown error"}`, response.status);
  return json;
}

export interface CheckoutSession {
  readonly id: string;
  readonly url: string | null;
  readonly status: "open" | "complete" | "expired";
  readonly payment_status: "paid" | "unpaid" | "no_payment_required";
  readonly payment_intent: string | null;
  readonly amount_total: number | null;
  readonly metadata: Readonly<Record<string, string>>;
  readonly livemode: boolean;
}

export interface StripeLine {
  readonly name: string;
  readonly description?: string;
  readonly unitMinor: number;
  readonly quantity: number;
}

/**
 * A Checkout page for one order. It expires after 30 minutes, Stripe's
 * shortest, and an unpaid order is released then. Sent once per order:
 * the order's token is the idempotency key.
 */
export function createCheckoutSession(
  keys: StripeKeys,
  input: {
    readonly orderId: string;
    readonly orderCode: string;
    readonly token: string;
    readonly email: string | null;
    readonly currency: string;
    readonly lines: readonly StripeLine[];
    readonly successUrl: string;
    readonly cancelUrl: string;
    readonly businessName: string;
  },
): Promise<CheckoutSession> {
  const currency = input.currency.toLowerCase();
  return call<CheckoutSession>(
    keys,
    "POST",
    "/checkout/sessions",
    {
      mode: "payment",
      customer_email: input.email ?? undefined,
      client_reference_id: input.orderCode,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      metadata: { order_id: input.orderId, order_code: input.orderCode },
      payment_intent_data: {
        description: `${input.businessName} ${input.orderCode}`.slice(0, 1000),
        metadata: { order_id: input.orderId, order_code: input.orderCode },
      },
      line_items: input.lines.map((line) => ({
        quantity: line.quantity,
        price_data: {
          currency,
          unit_amount: line.unitMinor,
          product_data: { name: line.name.slice(0, 250), ...(line.description ? { description: line.description.slice(0, 500) } : {}) },
        },
      })),
    },
    `checkout-${input.token}`,
  );
}

export function getCheckoutSession(keys: StripeKeys, id: string): Promise<CheckoutSession> {
  return call<CheckoutSession>(keys, "GET", `/checkout/sessions/${encodeURIComponent(id)}`);
}

export function expireCheckoutSession(keys: StripeKeys, id: string): Promise<CheckoutSession> {
  return call<CheckoutSession>(keys, "POST", `/checkout/sessions/${encodeURIComponent(id)}/expire`);
}

/** Gives money back on a card payment. `key` makes a double click one refund. */
export function refundPayment(keys: StripeKeys, paymentIntent: string, amountMinor: number, key: string) {
  return call<{ id: string; amount: number; status: string }>(
    keys,
    "POST",
    "/refunds",
    { payment_intent: paymentIntent, amount: amountMinor, reason: "requested_by_customer" },
    key,
  );
}

/**
 * Checks a webhook's Stripe-Signature header: an HMAC-SHA256, with the
 * webhook secret, of "<timestamp>.<body>", sent in the last five minutes.
 * https://docs.stripe.com/webhooks#verify-manually
 */
export async function verifyStripeSignature(body: string, header: string | null, secret: string | null, now = Date.now(), toleranceSeconds = 300): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = Number(parts.find((part) => part.startsWith("t="))?.slice(2));
  if (!Number.isFinite(timestamp) || Math.abs(now / 1000 - timestamp) > toleranceSeconds) return false;
  const signatures = parts.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3).toLowerCase());
  if (signatures.length === 0) return false;
  const expected = await hmac(secret, `${timestamp}.${body}`);
  return signatures.some((signature) => safeEqual(signature, expected));
}

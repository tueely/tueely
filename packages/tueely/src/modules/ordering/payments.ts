// Card checkouts that were never finished: the customer came back without
// paying, or Stripe's webhook never arrived. The checkout is closed on
// Stripe and here, and the order's stock goes back. If Stripe took the
// money after all, the order is marked paid instead.
import { overLimit, type TueelyServerContext } from "../../server/index.js";
import { mailAboutPaidOrder } from "./mail.js";
import { expireOrder, listStalePayments, markPaid } from "./orders.js";
import { expireCheckoutSession, getCheckoutSession, StripeError, stripeKeys } from "./stripe.js";

/** How long a card checkout can stay unpaid before it's closed here: Stripe's 30 minutes, and time for its webhook. */
export const UNPAID_MINUTES = 45;

/**
 * Marks a card order paid, and sends the emails about it: this is when an
 * order paid online really comes in. False when it was already paid, or
 * had closed.
 */
export async function settlePaid(tueely: TueelyServerContext, orderId: string, payment: Parameters<typeof markPaid>[2]): Promise<boolean> {
  const paid = await markPaid(tueely.db, orderId, payment);
  if (paid) await mailAboutPaidOrder(tueely, orderId);
  return paid;
}

/** Enough of an unpaid card order to close it. */
export interface UnpaidCheckout {
  readonly id: string;
  readonly stripeSession: string | null;
  readonly totalMinor: number;
}

/**
 * Closes an unpaid card order, and its Stripe checkout first if that's
 * still open, so the customer can't pay once the order is gone. Returns
 * whether the order was closed: false when Stripe says it was paid (the
 * order is marked paid then), or when Stripe couldn't be asked.
 */
export async function releaseCheckout(tueely: TueelyServerContext, order: UnpaidCheckout, actor: string): Promise<boolean> {
  const keys = stripeKeys(tueely.env);
  if (order.stripeSession && keys.secretKey) {
    try {
      const session = await getCheckoutSession(keys, order.stripeSession);
      if (session.payment_status === "paid") {
        await settlePaid(tueely, order.id, { paymentIntent: session.payment_intent, sessionId: session.id, amountMinor: session.amount_total ?? order.totalMinor });
        return false;
      }
      if (session.status === "open") await expireCheckoutSession(keys, session.id);
    } catch (error) {
      // No such checkout on this Stripe account, such as a test one after a
      // switch to live keys: there's nothing to close there, so close the order.
      if (!(error instanceof StripeError && error.status === 404)) {
        console.error("Couldn't close the Stripe checkout", error);
        return false;
      }
    }
  }
  return expireOrder(tueely.db, order.id, actor);
}

/**
 * Closes the card checkouts left unpaid past their time, for when Stripe's
 * webhook didn't arrive. Returns how many orders it closed.
 */
export async function settleStalePayments(tueely: TueelyServerContext, now = Date.now()): Promise<number> {
  // Without a key, no checkout can be checked, and none can have been started.
  if (!stripeKeys(tueely.env).secretKey) return 0;
  let closed = 0;
  for (const order of await listStalePayments(tueely.db, UNPAID_MINUTES, now)) {
    if (await releaseCheckout(tueely, order, "stripe")) closed += 1;
  }
  return closed;
}

/**
 * Runs settleStalePayments after the response is sent, at most every five
 * minutes across the site. The order board and checkout call it, so it
 * runs while the site is in use, and nobody waits for it.
 */
export function settleStalePaymentsLater(tueely: TueelyServerContext): void {
  if (!stripeKeys(tueely.env).secretKey) return;
  tueely.waitUntil(
    (async () => {
      if (await overLimit(tueely.db, { bucket: "ordering.unpaid", key: "all", limit: 1, windowMinutes: 5 })) return;
      await settleStalePayments(tueely);
    })().catch((error: unknown) => console.error("Closing unpaid checkouts failed", error)),
  );
}

// POST /api/stripe/webhook: Stripe saying a checkout was paid, expired or
// refunded. Only signed calls are believed, and each event is handled once.
// In Stripe's dashboard, send checkout.session.completed,
// checkout.session.async_payment_succeeded, checkout.session.expired,
// checkout.session.async_payment_failed and charge.refunded here, and set
// its signing secret as STRIPE_WEBHOOK_SECRET. The order board closes any
// checkout whose webhook never came (payments.ts).
import type { ActionFunctionArgs } from "react-router";
import { getTueely, logActivity, newId } from "../../../server/index.js";
import { expireOrder, getOrder, settlePaid, stripeKeys, verifyStripeSignature } from "../server.js";

interface StripeEvent {
  readonly id: string;
  readonly type: string;
  readonly data: { readonly object: Record<string, unknown> };
}

export async function loader() {
  return new Response("Use POST.", { status: 405, headers: { Allow: "POST" } });
}

export async function action({ context, request }: ActionFunctionArgs) {
  const tueely = getTueely(context);
  const { db } = tueely;
  const keys = stripeKeys(tueely.env);
  const body = await request.text();
  if (!(await verifyStripeSignature(body, request.headers.get("Stripe-Signature"), keys.webhookSecret))) {
    return new Response("Bad signature", { status: 400 });
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(body) as StripeEvent;
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const seen = await db.prepare("SELECT id FROM ordering_stripe_events WHERE id = ?").bind(event.id).first();
  if (seen) return new Response("Already handled", { status: 200 });

  const object = event.data.object;
  const orderId = typeof (object.metadata as Record<string, unknown> | undefined)?.order_id === "string" ? String((object.metadata as Record<string, unknown>).order_id) : null;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (orderId && object.payment_status === "paid") {
        const paid = await settlePaid(tueely, orderId, {
          paymentIntent: typeof object.payment_intent === "string" ? object.payment_intent : null,
          sessionId: String(object.id),
          amountMinor: typeof object.amount_total === "number" ? object.amount_total : 0,
        });
        // Paid for an order that had already closed: someone has to give the money back.
        const order = paid ? null : await getOrder(db, orderId);
        if (order && (order.status === "expired" || order.status === "cancelled") && order.paidMinor === 0) {
          await logActivity(db, { actor: "stripe", module: "ordering", summary: tueely.site.t("ordering.activity.paidAfterClose", { code: order.code }) });
        }
      }
      break;
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      if (orderId) await expireOrder(db, orderId);
      break;
    case "charge.refunded":
      await refundedOnStripe(tueely, object);
      break;
    default:
      break;
  }
  await db.prepare("INSERT OR IGNORE INTO ordering_stripe_events (id, type, created_at) VALUES (?, ?, ?)").bind(event.id, event.type, new Date().toISOString()).run();
  return new Response("OK", { status: 200 });
}

/** A refund made in Stripe's dashboard: recorded here too, for what this site hasn't recorded yet. */
async function refundedOnStripe(tueely: ReturnType<typeof getTueely>, charge: Record<string, unknown>) {
  const { db } = tueely;
  const paymentIntent = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
  const refunded = typeof charge.amount_refunded === "number" ? charge.amount_refunded : 0;
  if (!paymentIntent || refunded <= 0) return;
  const row = await db.prepare("SELECT id FROM ordering_orders WHERE stripe_payment = ?").bind(paymentIntent).first<{ id: string }>();
  if (!row) return;
  const order = await getOrder(db, row.id);
  if (!order) return;
  const online = await db
    .prepare("SELECT COALESCE(SUM(amount_minor), 0) AS total FROM ordering_payments WHERE order_id = ? AND kind = 'refund' AND method = 'online'")
    .bind(order.id)
    .first<{ total: number }>();
  const missing = Math.min(refunded - (online?.total ?? 0), order.paidMinor - order.refundedMinor);
  if (missing <= 0) return;
  const stamp = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE ordering_orders SET refunded_minor = refunded_minor + ?, updated_at = ? WHERE id = ? AND refunded_minor = ?").bind(missing, stamp, order.id, order.refundedMinor),
    db
      .prepare("INSERT INTO ordering_payments (id, order_id, kind, method, amount_minor, reference, staff_label, created_at) SELECT ?, ?, 'refund', 'online', ?, ?, 'stripe', ? WHERE changes() > 0")
      .bind(newId(), order.id, missing, paymentIntent, stamp),
    db.prepare("INSERT INTO ordering_events (order_id, status, note, actor, created_at) SELECT ?, 'refund', 'stripe', 'stripe', ? WHERE changes() > 0").bind(order.id, stamp),
  ]);
}

// The customer's own page for an order, at the secret address they were
// sent to: where it's got to, when it'll be ready, and what's in it. It
// checks again every 20 seconds while the order is being worked on.
import { useEffect } from "react";
import { Link, useLoaderData, useRevalidator, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { formatAddress } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice, Notice } from "../../../ui/index.js";
import { useCart } from "../cart.js";
import { getCheckoutSession, getOrderByToken, markPaid, orderingConfig, progressSteps, stripeKeys, whenText, type OrderWithLines } from "../server.js";

const WORDS = [
  "ordering.order.items",
  "ordering.order.keep",
  "ordering.order.receipt",
  "ordering.order.test",
  "ordering.order.pickupFrom",
  "ordering.order.deliverTo",
  "ordering.order.confirming",
  "ordering.order.notPaid",
  "ordering.order.cancelledNote",
  "ordering.totals.subtotal",
  "ordering.totals.discount",
  "ordering.totals.delivery",
  "ordering.totals.tip",
  "ordering.totals.total",
  "ordering.mine.title",
] as const;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  let order = await getOrderByToken(db, params.token ?? "");
  if (!order) throw new Response(site.t("ordering.problem.notFound"), { status: 404 });

  // Back from Stripe: confirm the payment now, rather than wait for the webhook.
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");
  if (order.status === "pending_payment" && sessionId && sessionId === order.stripeSession) {
    const keys = stripeKeys(tueely.env);
    try {
      const session = await getCheckoutSession(keys, sessionId);
      if (session.payment_status === "paid" && session.metadata.order_id === order.id) {
        await markPaid(db, order.id, { paymentIntent: session.payment_intent, sessionId: session.id, amountMinor: session.amount_total ?? order.totalMinor });
        order = (await getOrderByToken(db, order.token)) ?? order;
      }
    } catch (error) {
      console.error("Checking the Stripe payment failed; the webhook will confirm it", error);
    }
  }

  const config = await orderingConfig(tueely);
  const { currency, locale } = site.site;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const now = Date.now();
  const contact = site.site.contact;
  const statusKey = order.status === "completed" ? `ordering.customerStatus.completed.${order.fulfillment}` : `ordering.customerStatus.${order.status}`;
  const steps = progressSteps(order.fulfillment);
  const reached = steps.indexOf(order.status);

  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.order.title", { code: order.code }) }),
    words: wordsFor(site.t, WORDS),
    token: order.token,
    code: order.code,
    title: site.t("ordering.order.title", { code: order.code }),
    thanks: site.t("ordering.order.thanks", { name: order.customerName.split(" ")[0] ?? order.customerName }),
    status: order.status,
    statusText: site.t(statusKey),
    steps: order.status === "cancelled" || order.status === "expired" || order.channel === "counter" ? [] : steps.map((step, index) => ({ label: site.t(step === "completed" ? `ordering.customerStatus.completed.${order.fulfillment}` : `ordering.customerStatus.${step}`), done: index <= reached })),
    placed: site.t("ordering.order.placedAt", { time: whenText(site, order.createdAt, now) }),
    promise:
      order.promisedAt && (order.status === "new" || order.status === "accepted" || order.status === "out_for_delivery" || order.status === "pending_payment")
        ? site.t(order.fulfillment === "delivery" ? "ordering.order.arrivingAt" : "ordering.order.readyAt", { time: whenText(site, order.promisedAt, now) })
        : null,
    place: order.fulfillment === "delivery" ? [order.address, order.addressDetails].filter(Boolean).join(", ") : contact?.address ? formatAddress(contact.address) : null,
    isDelivery: order.fulfillment === "delivery",
    payment:
      order.refundedMinor > 0
        ? site.t("ordering.order.refunded", { amount: money(order.refundedMinor) })
        : order.paidMinor > 0
          ? site.t("ordering.order.paid", { amount: money(order.paidMinor) })
          : order.paymentMethod === "in_store" && order.status !== "cancelled"
            ? site.t(order.fulfillment === "delivery" ? "ordering.order.payAtDoor" : "ordering.order.payInStore", { amount: money(order.totalMinor) })
            : null,
    cancelReason: order.cancelReason ? site.t("ordering.order.reason", { reason: order.cancelReason }) : null,
    questions: contact?.phone ? site.t("ordering.order.questions", { phone: contact.phone }) : null,
    lines: order.lines.map((line) => ({ id: line.id, name: line.name, quantity: line.quantity, options: line.options.map((option) => option.name).join(", "), notes: line.notes, total: money(line.lineTotalMinor) })),
    totals: totalsOf(order, money, site.t, config.taxLabel),
    isTest: order.isTest,
    hasReceipt: order.paidMinor > 0,
    receiptHref: site.href("ordering.receipt", { token: order.token }),
    ordersHref: site.href("ordering.orders"),
    live: order.status === "pending_payment" || order.status === "new" || order.status === "accepted" || order.status === "ready" || order.status === "out_for_delivery",
    justPlaced: url.searchParams.has("placed") || url.searchParams.has("paid"),
  };
}

function totalsOf(order: OrderWithLines, money: (minor: number) => string, t: (key: string, values?: Record<string, string | number>) => string, taxLabel: string) {
  const rows: Array<{ label: string; value: string; strong?: boolean }> = [{ label: t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) rows.push({ label: t("ordering.totals.discount"), value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) rows.push({ label: t("ordering.totals.delivery"), value: money(order.deliveryMinor) });
  if (order.taxMinor > 0) rows.push({ label: t(order.taxIncluded ? "ordering.totals.taxIncluded" : "ordering.totals.tax", { label: taxLabel }), value: money(order.taxMinor) });
  if (order.tipMinor > 0) rows.push({ label: t("ordering.totals.tip"), value: money(order.tipMinor) });
  rows.push({ label: t("ordering.totals.total"), value: money(order.totalMinor), strong: true });
  return rows;
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function OrderStatusPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w } = data;
  const cart = useCart();
  const revalidator = useRevalidator();

  // The order is in: the cart can go, and the order is remembered for the link back.
  useEffect(() => {
    if (data.justPlaced && cart.ready && cart.recent?.token !== data.token) cart.placed({ token: data.token, code: data.code });
  }, [data.justPlaced, data.token, data.code, cart]);

  useEffect(() => {
    if (!data.live) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") void revalidator.revalidate();
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [data.live, revalidator]);

  const closed = data.status === "cancelled" || data.status === "expired";
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{data.title}</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{closed ? data.statusText : data.justPlaced ? data.thanks : data.statusText}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={closed ? "danger" : data.status === "completed" ? "success" : "primary"}>{data.statusText}</Badge>
          {data.isTest ? <Badge>{w["ordering.order.test"]}</Badge> : null}
        </div>
      </header>

      {data.status === "pending_payment" ? <Notice>{w["ordering.order.confirming"]}</Notice> : null}
      {data.status === "expired" ? <Notice tone="danger">{w["ordering.order.notPaid"]}</Notice> : null}
      {data.status === "cancelled" ? (
        <Notice tone="danger">
          {w["ordering.order.cancelledNote"]} {data.cancelReason}
        </Notice>
      ) : null}

      {data.steps.length > 0 ? (
        <ol className="grid grid-cols-4 gap-2" aria-label={data.statusText}>
          {data.steps.map((step) => (
            <li key={step.label} className="flex flex-col gap-2">
              <span className={`h-1.5 rounded-full ${step.done ? "bg-primary" : "bg-muted"}`} />
              <span className={`text-xs ${step.done ? "font-medium text-foreground" : "text-muted-foreground"}`}>{step.label}</span>
            </li>
          ))}
        </ol>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-5 text-sm">
        {data.promise ? <p className="text-base font-semibold text-foreground">{data.promise}</p> : null}
        <p className="mt-1 text-muted-foreground">{data.placed}</p>
        {data.place ? (
          <p className="mt-3">
            <span className="text-muted-foreground">{data.isDelivery ? w["ordering.order.deliverTo"] : w["ordering.order.pickupFrom"]}: </span>
            {data.place}
          </p>
        ) : null}
        {data.payment ? <p className="mt-3 font-medium">{data.payment}</p> : null}
        {data.questions ? <p className="mt-3 text-muted-foreground">{data.questions}</p> : null}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">{w["ordering.order.items"]}</h2>
        <ul className="mt-3 flex flex-col divide-y divide-border text-sm">
          {data.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3 py-2">
              <span>
                {line.quantity} × {line.name}
                {line.options ? <span className="block text-xs text-muted-foreground">{line.options}</span> : null}
                {line.notes ? <span className="block text-xs italic text-muted-foreground">{line.notes}</span> : null}
              </span>
              <span>{line.total}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 flex flex-col gap-1 border-t border-border pt-3 text-sm">
          {data.totals.map((row) => (
            <div key={row.label} className={`flex justify-between ${row.strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex flex-wrap gap-3">
        {data.hasReceipt ? (
          <Link to={data.receiptHref} className={buttonClass("secondary", "md")}>
            {w["ordering.order.receipt"]}
          </Link>
        ) : null}
        <Link to={data.ordersHref} className={buttonClass("ghost", "md")}>
          {w["ordering.mine.title"]}
        </Link>
      </div>
      {data.live ? <p className="text-xs text-muted-foreground">{w["ordering.order.keep"]}</p> : null}
    </main>
  );
}

// The customer's own page for an order, at the secret address they were
// sent to: where it's got to, when it'll be ready or how to follow it, and
// what's in it. It checks again every 20 seconds while the order is being
// worked on.
import { useEffect } from "react";
import { Link, useLoaderData, useRevalidator, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { formatAddress, formatDate, formatPhone, localDate, localeRegion, mapSearchUrl, phoneHref } from "../../../core/index.js";
import { getPageMeta, getTueely, isMailSent } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice, IconMapPin, IconReceipt, IconTruck, MoreLink } from "../../../ui/index.js";
import { useCart } from "../cart.js";
import { addressText, aroundText, customerStatusText, getCheckoutSession, getOrderByToken, orderingConfig, progressSteps, settlePaid, shippingText, stripeKeys, trackingText, whenText, type OrderWithLines } from "../server.js";
import { TotalsList, type TotalRow } from "../totals-list.js";

const WORDS = [
  "ordering.order.items",
  "ordering.order.keep",
  "ordering.order.receipt",
  "ordering.order.test",
  "ordering.order.steps",
  "ordering.order.confirming",
  "ordering.order.notPaid",
  "ordering.order.cancelledNote",
  "ordering.order.follow",
  "ordering.detail.directions",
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
        await settlePaid(tueely, order.id, { paymentIntent: session.payment_intent, sessionId: session.id, amountMinor: session.amount_total ?? order.totalMinor });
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
  const steps = progressSteps(order.fulfillment);
  const reached = steps.indexOf(order.status);

  const isLive = order.status === "pending_payment" || order.status === "new" || order.status === "accepted" || order.status === "ready" || order.status === "out_for_delivery";
  const isSent = order.fulfillment === "shipping";
  const isBrought = isSent || order.fulfillment === "delivery";
  const place = isBrought ? addressText(site, order) : contact?.address ? formatAddress(contact.address) : null;
  const payment =
    order.refundedMinor > 0
      ? site.t("ordering.order.refunded", { amount: money(order.refundedMinor) })
      : order.paidMinor > 0
        ? site.t("ordering.order.paid", { amount: money(order.paidMinor) })
        : order.paymentMethod === "in_store" && order.status !== "cancelled"
          ? site.t(order.fulfillment === "delivery" ? "ordering.order.payAtDoor" : "ordering.order.payInStore", { amount: money(order.totalMinor) })
          : null;
  const facts = [
    { label: site.t("ordering.order.placed"), text: whenText(site, order.createdAt, now) },
    place ? { label: site.t(isSent ? "ordering.order.sendTo" : isBrought ? "ordering.order.deliverTo" : "ordering.order.pickupFrom"), text: place } : null,
    isSent ? { label: site.t("ordering.order.sendBy"), text: shippingText(order) ?? "" } : null,
    order.tracking?.carrier || order.tracking?.number ? { label: site.t("ordering.tracking.carrier"), text: trackingText(order.tracking) } : null,
    payment ? { label: site.t("ordering.field.payment"), text: payment } : null,
  ];

  /** When it'll be there or ready, or for a parcel when it left. */
  const promise = async () => {
    if (isSent) {
      if (order.status === "completed" && order.completedAt) {
        const left = localDate(Date.parse(order.completedAt), site.site.timezone);
        return left === localDate(now, site.site.timezone) ? site.t("ordering.order.leftToday") : site.t("ordering.order.leftOn", { date: formatDate(left, locale) });
      }
      return isLive && order.status !== "pending_payment" && (await isMailSent(tueely, "ordering.sent")) ? site.t("ordering.order.willSend") : null;
    }
    const isComing = order.status === "new" || order.status === "accepted" || order.status === "out_for_delivery" || order.status === "pending_payment";
    return order.promisedAt && isComing ? site.t(isBrought ? "ordering.order.arrivingAt" : "ordering.order.readyAt", { time: aroundText(site, order.promisedAt, now) }) : null;
  };

  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.order.title", { code: order.code }) }),
    words: wordsFor(site.t, WORDS),
    token: order.token,
    code: order.code,
    title: site.t("ordering.order.title", { code: order.code }),
    thanks: site.t("ordering.order.thanks", { name: order.customerName.split(" ")[0] ?? order.customerName }),
    status: order.status,
    statusText: customerStatusText(site, order),
    steps:
      order.status === "cancelled" || order.status === "expired" || order.channel === "counter"
        ? []
        : steps.map((step, index) => ({ label: customerStatusText(site, { status: step, fulfillment: order.fulfillment }), done: index <= reached, isNow: index === reached })),
    promise: await promise(),
    // Where the courier says it is. Once a delivery is at the door there's nothing left to follow.
    followHref: order.tracking?.url && (isSent ? order.status === "completed" : isLive) ? order.tracking.url : null,
    facts: facts.filter((fact) => fact !== null),
    directions: order.fulfillment === "pickup" && isLive && contact?.address ? mapSearchUrl(contact.address) : null,
    cancelReason: order.cancelReason ? site.t("ordering.order.reason", { reason: order.cancelReason }) : null,
    questions: contact?.phone ? { text: site.t("ordering.order.questions", { phone: formatPhone(contact.phone, localeRegion(locale)) }), href: phoneHref(contact.phone, localeRegion(locale)) } : null,
    lines: order.lines.map((line) => ({ id: line.id, name: line.name, quantity: line.quantity, options: line.options.map((option) => option.name).join(", "), notes: line.notes, total: money(line.lineTotalMinor) })),
    totals: totalsOf(order, money, site.t, config.taxLabel),
    isTest: order.isTest,
    receiptHref: order.paidMinor > 0 ? site.href("ordering.receipt", { token: order.token }) : null,
    ordersHref: site.href("ordering.orders"),
    live: isLive,
    justPlaced: url.searchParams.has("placed") || url.searchParams.has("paid"),
  };
}

function totalsOf(order: OrderWithLines, money: (minor: number) => string, t: (key: string, values?: Record<string, string | number>) => string, taxLabel: string) {
  const rows: TotalRow[] = [{ label: t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) rows.push({ label: t("ordering.totals.discount"), value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) rows.push({ label: t(order.shipping ? "ordering.totals.shipping" : "ordering.totals.delivery"), value: money(order.deliveryMinor) });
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
    <main className="pb-20 pt-6 sm:pt-10 lg:pb-28">
      <div className="site-width grid gap-12">
        <section className={`rounded-card p-6 sm:p-10 lg:p-12 ${closed ? "bg-muted" : "tone-brand"}`}>
          <p className="type-figures flex flex-wrap items-center gap-x-4 gap-y-2 font-semibold">
            {data.title}
            {data.isTest ? <Badge>{w["ordering.order.test"]}</Badge> : null}
          </p>
          <h1 className="display-lg mt-3">{!closed && data.justPlaced ? data.thanks : data.statusText}</h1>
          <div aria-live="polite" className="mt-4 grid max-w-2xl gap-2 text-lg leading-relaxed">
            {data.promise ? <p className="text-xl font-bold sm:text-2xl">{data.promise}</p> : null}
            {data.status === "pending_payment" ? <p>{w["ordering.order.confirming"]}</p> : null}
            {data.status === "expired" ? <p>{w["ordering.order.notPaid"]}</p> : null}
            {data.status === "cancelled" ? (
              <p>
                {w["ordering.order.cancelledNote"]} {data.cancelReason}
              </p>
            ) : null}
          </div>
          {data.steps.length > 0 ? (
            <ol aria-label={w["ordering.order.steps"]} className="mt-8 grid auto-cols-fr grid-flow-col gap-1.5 sm:mt-10 sm:gap-2.5">
              {data.steps.map((step) => (
                <li key={step.label} aria-current={step.isNow ? "step" : undefined} className={`grid content-start gap-2.5 text-[0.8125rem] leading-snug sm:text-[0.9375rem] ${step.done ? "font-bold" : ""}`}>
                  <span aria-hidden="true" className={`h-2 rounded-full ${step.done ? "bg-current" : "bg-current/30"}`} />
                  {step.label}
                </li>
              ))}
            </ol>
          ) : null}
          {data.followHref ? (
            <a href={data.followHref} target="_blank" rel="noopener" className={`${buttonClass("primary", "lg")} mt-8 sm:mt-10`}>
              <IconTruck className="size-5" />
              {w["ordering.order.follow"]}
            </a>
          ) : null}
        </section>

        <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-x-24">
          <section>
            <h2 className="display-sm">{w["ordering.order.items"]}</h2>
            <ul className="mt-5 border-t-2 border-foreground">
              {data.lines.map((line) => (
                <li key={line.id} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-3 border-b border-border py-4">
                  <span className="type-number text-xl leading-tight">{line.quantity}</span>
                  <span>
                    <span className="font-semibold">{line.name}</span>
                    {line.options ? <span className="mt-0.5 block text-sm text-muted-foreground">{line.options}</span> : null}
                    {line.notes ? <span className="mt-0.5 block text-sm italic text-muted-foreground">{line.notes}</span> : null}
                  </span>
                  <span className="type-figures font-semibold">{line.total}</span>
                </li>
              ))}
            </ul>
            <TotalsList rows={data.totals} className="mt-5 sm:ml-auto sm:max-w-xs" />
          </section>

          <aside className="grid gap-7">
            <dl className="grid border-t-2 border-foreground">
              {data.facts.map((fact) => (
                <div key={fact.label} className="grid gap-0.5 border-b border-border py-4">
                  <dt className="text-sm text-muted-foreground">{fact.label}</dt>
                  <dd className="font-semibold leading-snug">{fact.text}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2.5">
              {data.directions ? (
                <a href={data.directions} target="_blank" rel="noopener" className={buttonClass("secondary")}>
                  <IconMapPin className="size-4.5" />
                  {w["ordering.detail.directions"]}
                </a>
              ) : null}
              {data.receiptHref ? (
                <Link to={data.receiptHref} className={buttonClass("secondary")}>
                  <IconReceipt className="size-4.5" />
                  {w["ordering.order.receipt"]}
                </Link>
              ) : null}
            </div>
            <div className="grid justify-items-start gap-4 text-[0.9375rem] text-muted-foreground">
              {data.questions ? (
                <a href={data.questions.href} className="tap-box font-semibold text-foreground underline underline-offset-4">
                  {data.questions.text}
                </a>
              ) : null}
              {data.live ? <p>{w["ordering.order.keep"]}</p> : null}
              <MoreLink href={data.ordersHref} label={w["ordering.mine.title"]} className="text-foreground" />
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

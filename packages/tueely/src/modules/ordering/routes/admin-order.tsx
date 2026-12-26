// One order, for staff: the customer's details, what's in it, the payments
// and everything that happened to it. Move it on, send it, cancel it, or
// refund it.
import type { ReactNode } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { currencyDigits, dateFormat, formatPhone, listFormat, localeRegion, phoneHref } from "../../../core/index.js";
import { formChecked, formMoney, formText, getTueely, isMailSent, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, Checkbox, CopyButton, Field, formatPrice, IconChevronDown, IconMail, IconMapPin, IconPackage, IconPhone, IconPrinter, IconReceipt, IconTruck, Input, Select } from "../../../ui/index.js";
import {
  addressText,
  advanceOrder,
  canFollow,
  cancelOrder,
  CARRIERS,
  directionsUrl,
  expireCheckoutSession,
  getOrder,
  listEvents,
  listPayments,
  mailAboutParcel,
  nextStatuses,
  orderingConfig,
  paymentText,
  problemText,
  readTracking,
  recordRefund,
  refundPayment,
  sendOrder,
  setTracking,
  shippingText,
  statusText,
  stripeKeys,
  trackingText,
  sinceText,
  whenText,
  type OrderStatus,
  type PaymentMethod,
} from "../server.js";
import { OTHER_CARRIER, TrackingFields } from "../tracking-fields.js";

const WORDS = [
  "ordering.detail.timeline",
  "ordering.detail.payments",
  "ordering.detail.cancel",
  "ordering.detail.cancelReason",
  "ordering.detail.refund",
  "ordering.detail.refundAmount",
  "ordering.detail.refundMethod",
  "ordering.detail.refundLines",
  "ordering.detail.restock",
  "ordering.detail.refundReason",
  "ordering.detail.directions",
  "ordering.detail.call",
  "ordering.detail.print",
  "ordering.detail.back",
  "ordering.field.customer",
  "ordering.field.phone",
  "ordering.field.email",
  "ordering.field.address",
  "ordering.field.notes",
  "ordering.field.when",
  "ordering.field.payment",
  "ordering.detail.items",
  "ordering.detail.ordered",
  "ordering.detail.unpaid",
  "ordering.order.receipt",
  "ordering.board.test",
  "ordering.action.accepted",
  "ordering.action.ready",
  "ordering.action.out_for_delivery",
  "ordering.action.completed",
  "ordering.method.online",
  "ordering.method.cash",
  "ordering.method.card",
  "ordering.method.mobile",
  "ordering.checkout.choose",
  "ordering.order.follow",
  "ordering.order.sendBy",
  "ordering.send.title",
  "ordering.send.carrier",
  "ordering.send.other",
  "ordering.send.otherName",
  "ordering.send.number",
  "ordering.send.link",
  "ordering.send.linkHint",
  "ordering.send.button",
  "ordering.send.save",
  "ordering.send.tell",
  "ordering.send.change",
  "ordering.send.byOthers",
  "ordering.send.byOthersAbout",
  "ordering.send.copy",
  "ordering.send.copied",
  "ordering.send.slip",
  "core.admin.optional",
] as const;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.orders");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const order = await getOrder(db, params.id ?? "");
  if (!order) throw new Response(site.t("ordering.problem.notFound"), { status: 404 });
  const [events, payments, config] = await Promise.all([listEvents(db, order.id), listPayments(db, order.id), orderingConfig(tueely)]);
  const { currency, locale, timezone } = site.site;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const at = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : site.t(`ordering.method.${name}`));
  const paidWith = [...new Set(payments.filter((payment) => payment.kind === "payment").map((payment) => method(payment.method)))];
  const canRefund = staff.permissions.has("ordering.refunds");
  const refundable = order.paidMinor - order.refundedMinor;
  const isParcel = order.fulfillment === "shipping";
  const tellsThem = isParcel && order.customerEmail !== null && (await isMailSent(tueely, "ordering.sent"));
  const totals: Array<{ label: string; value: string; strong?: boolean }> = [{ label: site.t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) totals.push({ label: site.t("ordering.totals.discount"), value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) totals.push({ label: site.t(isParcel ? "ordering.totals.shipping" : "ordering.totals.delivery"), value: money(order.deliveryMinor) });
  if (order.taxMinor > 0) totals.push({ label: site.t(order.taxIncluded ? "ordering.totals.taxIncluded" : "ordering.totals.tax", { label: config.taxLabel }), value: money(order.taxMinor) });
  if (order.tipMinor > 0) totals.push({ label: site.t("ordering.totals.tip"), value: money(order.tipMinor) });
  totals.push({ label: site.t("ordering.totals.total"), value: money(order.totalMinor), strong: true });
  if (order.paidMinor > 0) totals.push({ label: site.t("ordering.totals.paid"), value: money(order.paidMinor) });
  if (order.refundedMinor > 0) totals.push({ label: site.t("ordering.totals.refunded"), value: `−${money(order.refundedMinor)}` });

  return {
    words: wordsFor(site.t, WORDS),
    title: site.t("ordering.order.title", { code: order.code }),
    id: order.id,
    status: order.status,
    statusText: statusText(site, order),
    isTest: order.isTest,
    closed: order.status === "cancelled" || order.status === "expired",
    done: order.status === "completed",
    fulfillment: site.t(`ordering.fulfillment.${order.fulfillment}`),
    customer: order.customerName,
    phone: order.customerPhone ? { text: formatPhone(order.customerPhone, localeRegion(locale)), href: phoneHref(order.customerPhone) } : null,
    email: order.customerEmail,
    address: addressText(site, order, isParcel ? "\n" : ", "),
    directions: order.fulfillment === "delivery" ? directionsUrl(order) : null,
    notes: order.notes,
    ordered: at.format(new Date(order.createdAt)),
    when: order.promisedAt ? whenText(site, order.promisedAt) : null,
    shipping: shippingText(order),
    // A parcel that hasn't left: who takes it is asked here.
    send: isParcel && (order.status === "new" || order.status === "accepted") ? { about: site.t(tellsThem ? "ordering.send.about" : "ordering.send.aboutQuiet") } : null,
    follow: canFollow(order) ? { isParcel, tellsThem, tracking: order.tracking, text: trackingText(order.tracking), sent: order.completedAt ? site.t("ordering.send.sent", { time: sinceText(site, order.completedAt) }) : null } : null,
    carriers: CARRIERS.map((carrier) => ({ name: carrier.name, hasLink: carrier.link !== null })),
    slipHref: isParcel && site.hasRoute("ordering.slip") ? site.href("ordering.slip", { id: order.id }) : null,
    // How it was paid, or how it will be.
    isPaid: order.paidMinor >= order.totalMinor,
    payment: order.paidMinor >= order.totalMinor && paidWith.length > 0 ? listFormat(locale).format(paidWith) : paymentText(site, order),
    paymentReference: order.stripePayment,
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      quantity: line.quantity,
      refunded: line.refundedQuantity > 0 ? site.t("ordering.detail.refundedCount", { count: line.refundedQuantity }) : null,
      left: line.quantity - line.refundedQuantity,
      options: line.options.map((option) => option.name).join(", "),
      notes: line.notes,
      total: money(line.lineTotalMinor),
      bin: line.binLocation,
      hasItem: line.itemId !== null,
    })),
    totals,
    payments: payments.map((payment) => ({
      id: payment.id,
      label: `${payment.kind === "refund" ? `${site.t("ordering.status.refund")}: ` : ""}${method(payment.method)}`,
      reference: payment.reference,
      amount: `${payment.kind === "refund" ? "−" : ""}${money(payment.amountMinor)}`,
      when: at.format(new Date(payment.createdAt)),
      by: payment.staffLabel,
    })),
    events: events.map((event) => ({
      id: event.id,
      what: event.status === "accepted" || event.status === "completed" ? statusText(site, { status: event.status, fulfillment: order.fulfillment }) : site.t(`ordering.status.${event.status}`),
      note: event.note && !/^(card|in_store|paid|till|collected)$/.test(event.note) ? event.note : null,
      who: event.actor === "customer" ? site.t("ordering.detail.byCustomer") : event.actor,
      when: at.format(new Date(event.createdAt)),
    })),
    // Sending a parcel has a form of its own.
    next: nextStatuses(order.status, order.fulfillment).filter((to) => !isParcel || to !== "completed"),
    canCancel: (order.status === "pending_payment" || order.status === "new" || order.status === "accepted" || order.status === "ready" || order.status === "out_for_delivery") && (order.paidMinor === 0 || canRefund),
    cancelConfirm: site.t("ordering.detail.cancelConfirm", { code: order.code }),
    canRefund: canRefund && refundable > 0,
    refundLeft: site.t("ordering.detail.refundLeft", { amount: money(refundable) }),
    refundDefault: (refundable / 10 ** currencyDigits(currency)).toFixed(currencyDigits(currency)),
    canStripeRefund: order.stripePayment !== null && stripeKeys(tueely.env).secretKey !== null,
    mobileName: config.mobileMoneyName,
    receiptHref: order.paidMinor > 0 ? site.href("ordering.receipt", { token: order.token }) : null,
    backHref: site.href("ordering.board"),
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  // What someone may do depends on the order, so each step below asks again.
  await requireStaff(context, request);
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const id = params.id ?? "";
  const order = await getOrder(db, id);
  if (!order) throw new Response(site.t("ordering.problem.notFound"), { status: 404 });

  if (intent === "advance") {
    const staff = await requireStaff(context, request, "ordering.orders");
    const result = await advanceOrder(db, id, formText(form, "to", 20) as OrderStatus, staff.name);
    return result.ok ? { ok: true as const, message: site.t("ordering.detail.moved") } : { ok: false as const, message: problemText(site, result.problem) };
  }

  if (intent === "send" || intent === "track") {
    const staff = await requireStaff(context, request, "ordering.orders");
    const carrier = formText(form, "carrier", 60);
    const link = formText(form, "link", 500);
    const tracking = readTracking({ carrier: carrier === OTHER_CARRIER ? formText(form, "otherCarrier", 60) : carrier, number: formText(form, "number", 60), url: link });
    if (link && tracking?.url !== link) return { ok: false as const, message: site.t("ordering.problem.trackingLink") };
    const result = intent === "send" ? await sendOrder(db, id, tracking, staff.name) : await setTracking(db, id, tracking, staff.name);
    if (!result.ok) return { ok: false as const, message: problemText(site, result.problem) };
    const changed = intent === "send" || formChecked(form, "tell") ? await getOrder(db, id) : null;
    if (changed?.fulfillment === "shipping") mailAboutParcel(tueely, changed);
    return { ok: true as const, message: intent === "send" ? site.t("ordering.send.done", { code: order.code }) : site.t("ordering.send.saved") };
  }

  if (intent === "cancel") {
    const staff = await requireStaff(context, request, order.paidMinor > 0 ? "ordering.refunds" : "ordering.orders");
    const keys = stripeKeys(tueely.env);
    if (order.status === "pending_payment" && order.stripeSession && keys.secretKey) {
      try {
        await expireCheckoutSession(keys, order.stripeSession);
      } catch (error) {
        // Paid or closed already: the webhook tells us which.
        console.error("Couldn't close the Stripe checkout", error);
      }
    }
    const result = await cancelOrder(db, id, formText(form, "reason", 300), staff.name);
    if (!result.ok) return { ok: false as const, message: problemText(site, result.problem) };
    await logActivity(db, { actor: staff.name, module: "ordering", summary: site.t("ordering.activity.cancelled", { code: order.code }) });
    return { ok: true as const, message: site.t("ordering.detail.cancelled") };
  }

  if (intent === "refund") {
    const staff = await requireStaff(context, request, "ordering.refunds");
    const amount = formMoney(form, "amount", site.site.currency);
    const method = formText(form, "method", 10) as PaymentMethod;
    if (amount === null || !["online", "cash", "card", "mobile"].includes(method)) {
      return { ok: false as const, message: problemText(site, { key: "ordering.problem.refundAmount", values: { amount: order.paidMinor - order.refundedMinor } }) };
    }
    const lines = order.lines
      .map((line) => ({ lineId: line.id, quantity: Math.max(0, Math.floor(Number(form.get(`line:${line.id}`) ?? 0)) || 0) }))
      .filter((line) => line.quantity > 0);
    let reference = formText(form, "reference", 60);
    if (method === "online") {
      const keys = stripeKeys(tueely.env);
      if (!order.stripePayment || !keys.secretKey) return { ok: false as const, message: site.t("ordering.problem.noStripePayment") };
      if (amount <= 0 || amount > order.paidMinor - order.refundedMinor) {
        return { ok: false as const, message: problemText(site, { key: "ordering.problem.refundAmount", values: { amount: order.paidMinor - order.refundedMinor } }) };
      }
      try {
        const refund = await refundPayment(keys, order.stripePayment, amount, `refund-${order.id}-${order.refundedMinor}-${amount}`);
        reference = refund.id;
      } catch (error) {
        return { ok: false as const, message: site.t("ordering.problem.stripeRefund", { message: error instanceof Error ? error.message : String(error) }) };
      }
    }
    const result = await recordRefund(
      db,
      { orderId: id, amountMinor: amount, lines, method, reference, restock: form.get("restock") === "on", reason: formText(form, "reason", 200), actor: staff.name },
      order.refundedMinor,
    );
    if (!result.ok) return { ok: false as const, message: problemText(site, result.problem) };
    await logActivity(db, {
      actor: staff.name,
      module: "ordering",
      summary: site.t("ordering.activity.refunded", { amount: formatPrice(amount, site.site.currency, site.site.locale), code: order.code }),
    });
    return { ok: true as const, message: site.t("ordering.detail.refundDone") };
  }
  return { ok: false as const, message: site.t("ordering.problem.tryAgain") };
}

export default function AdminOrderPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const { words: w } = data;
  const row = "flex items-baseline justify-between gap-6";
  return (
    <AdminPage
      title={data.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={data.closed ? "danger" : data.done ? "success" : "primary"}>{data.statusText}</Badge>
          <Badge>{data.fulfillment}</Badge>
          {data.isTest ? <Badge>{w["ordering.board.test"]}</Badge> : null}
        </span>
      }
      back={{ href: data.backHref, label: w["ordering.detail.back"] }}
      actions={
        <>
          {data.receiptHref ? (
            <Link to={`${data.receiptHref}?print=1`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
              <IconReceipt className="size-4.5" />
              {w["ordering.detail.print"]}
            </Link>
          ) : null}
          {data.next.map((to) => (
            <Form key={to} method="post">
              <input type="hidden" name="intent" value="advance" />
              <Button name="to" value={to} disabled={busy}>
                {w[`ordering.action.${to}` as "ordering.action.accepted"]}
              </Button>
            </Form>
          ))}
        </>
      }
    >
      <ActionNotice result={result} saved="" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-6">
          {data.send ? (
            <AdminSection id="send" title={w["ordering.send.title"]} description={data.send.about}>
              <div className="grid items-start gap-x-8 gap-y-7 sm:grid-cols-2">
                <div>
                  <p className="text-sm font-semibold">{data.shipping}</p>
                  <address className="mt-2 whitespace-pre-line rounded-[0.625rem] bg-muted px-4 py-3.5 text-[1.0625rem] font-semibold not-italic leading-snug">
                    {data.customer}
                    {"\n"}
                    {data.address}
                  </address>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <CopyButton text={[data.customer, data.address].join("\n")} label={w["ordering.send.copy"]} done={w["ordering.send.copied"]} />
                    {data.slipHref ? <SlipLink href={data.slipHref} label={w["ordering.send.slip"]} /> : null}
                  </div>
                </div>
                <Form method="post" className="grid gap-5">
                  <input type="hidden" name="intent" value="send" />
                  <TrackingFields carriers={data.carriers} tracking={null} words={w} />
                  <Button disabled={busy}>{w["ordering.send.button"]}</Button>
                </Form>
              </div>
            </AdminSection>
          ) : null}
          {data.follow?.isParcel ? (
            <AdminSection flush>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-5 py-5 sm:px-6">
                <IconPackage className="size-7 shrink-0 text-muted-foreground" />
                <p className="min-w-0 flex-1 leading-snug">
                  <span className="block font-bold">{data.follow.sent ?? data.statusText}</span>
                  <span className="type-figures block break-words text-[0.9375rem] text-muted-foreground">{data.follow.text || data.shipping}</span>
                </p>
                <span className="flex flex-wrap gap-2">
                  {data.follow.tracking?.url ? (
                    <a href={data.follow.tracking.url} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
                      <IconTruck className="size-4" />
                      {w["ordering.order.follow"]}
                    </a>
                  ) : null}
                  {data.slipHref ? <SlipLink href={data.slipHref} label={w["ordering.send.slip"]} /> : null}
                </span>
              </div>
              <details className="group border-t border-border">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-3.5 text-[0.9375rem] font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
                  {w["ordering.send.change"]}
                  <IconChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <TrackingForm className="px-5 pb-6 sm:px-6" data={data} words={w} busy={busy} tells={data.follow.tellsThem} />
              </details>
            </AdminSection>
          ) : null}
          <AdminSection flush title={w["ordering.detail.items"]}>
            <ul>
              {data.lines.map((line) => (
                <li key={line.id} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-3 border-b border-border px-5 py-3.5 text-[0.9375rem] sm:px-6">
                  <span className="type-number text-lg leading-[1.3]">{line.quantity}</span>
                  <span>
                    <span className="font-semibold">{line.name}</span>
                    {line.refunded ? (
                      <Badge tone="danger" className="ml-2">
                        {line.refunded}
                      </Badge>
                    ) : null}
                    {line.options ? <span className="block text-sm text-muted-foreground">{line.options}</span> : null}
                    {line.notes ? <span className="mt-1 block w-fit rounded-[0.375rem] bg-accent px-2 py-1 text-sm font-medium text-accent-foreground">{line.notes}</span> : null}
                    {line.bin ? <span className="block text-sm text-muted-foreground">{line.bin}</span> : null}
                  </span>
                  <span className="type-figures font-semibold">{line.total}</span>
                </li>
              ))}
            </ul>
            <dl className="type-figures grid gap-1.5 px-5 py-4 text-[0.9375rem] sm:px-6">
              {data.totals.map((total) => (
                <div key={total.label} className={`${row} ${total.strong ? "py-1 text-lg font-bold" : "text-muted-foreground"}`}>
                  <dt>{total.label}</dt>
                  <dd>{total.value}</dd>
                </div>
              ))}
            </dl>
          </AdminSection>

          {data.payments.length > 0 ? (
            <AdminSection flush title={w["ordering.detail.payments"]}>
              <ul>
                {data.payments.map((payment) => (
                  <li key={payment.id} className={`${row} border-b border-border px-5 py-3.5 text-[0.9375rem] last:border-0 sm:px-6`}>
                    <span className="min-w-0">
                      <span className="font-semibold">{payment.label}</span>
                      <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                        <span>{payment.when}</span>
                        {payment.by ? <span>{payment.by}</span> : null}
                        {payment.reference ? <span className="break-all">{payment.reference}</span> : null}
                      </span>
                    </span>
                    <span className="type-figures font-semibold">{payment.amount}</span>
                  </li>
                ))}
              </ul>
            </AdminSection>
          ) : null}

          {data.events.length > 0 ? (
            <AdminSection title={w["ordering.detail.timeline"]}>
              <ol className="grid">
                {data.events.map((event) => (
                  <li key={event.id} className="group relative pb-5 pl-7 text-[0.9375rem] last:pb-0">
                    <span aria-hidden="true" className="absolute left-0 top-1.5 size-3 rounded-full border-2 border-foreground bg-card group-last:bg-foreground" />
                    <span aria-hidden="true" className="absolute bottom-0 left-[0.3125rem] top-5 w-0.5 bg-border group-last:hidden" />
                    <span className="font-semibold">{event.what}</span>
                    {event.note ? <span className="block leading-snug">{event.note}</span> : null}
                    <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                      <span>{event.when}</span>
                      {event.who ? <span>{event.who}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            </AdminSection>
          ) : null}
        </div>

        <div className="grid min-w-0 gap-6">
          <AdminSection title={data.customer || w["ordering.field.customer"]}>
            {data.notes ? <p className="mb-5 rounded-[0.5rem] bg-accent px-3.5 py-2.5 text-[0.9375rem] font-medium leading-snug text-accent-foreground">{data.notes}</p> : null}
            <ul className="grid gap-3 text-[0.9375rem]">
              {data.phone ? (
                <Reach icon={<IconPhone className="size-4.5" />}>
                  <a href={data.phone.href} className="tap-box type-figures font-semibold underline-offset-4 hover:underline">
                    {data.phone.text}
                  </a>
                </Reach>
              ) : null}
              {data.email ? (
                <Reach icon={<IconMail className="size-4.5" />}>
                  <a href={`mailto:${data.email}`} className="tap-box break-all font-semibold underline-offset-4 hover:underline">
                    {data.email}
                  </a>
                </Reach>
              ) : null}
              {data.address && !data.send ? (
                <Reach icon={<IconMapPin className="size-4.5" />}>
                  <span className="whitespace-pre-line">{data.address}</span>
                  {data.directions ? (
                    <a href={data.directions} target="_blank" rel="noopener" className="tap-box mt-0.5 block w-fit font-semibold text-link underline-offset-4 hover:underline">
                      {w["ordering.detail.directions"]}
                    </a>
                  ) : null}
                </Reach>
              ) : null}
            </ul>
            <dl className="mt-5 grid border-t border-border text-[0.9375rem]">
              <Detail label={w["ordering.detail.ordered"]} value={data.ordered} />
              {data.when ? <Detail label={w["ordering.field.when"]} value={data.when} /> : null}
              {data.shipping ? <Detail label={w["ordering.order.sendBy"]} value={data.shipping} /> : null}
              <Detail
                label={w["ordering.field.payment"]}
                value={
                  <>
                    {data.isPaid || data.closed ? null : <Badge tone="danger" className="mb-1.5">{w["ordering.detail.unpaid"]}</Badge>}
                    <span className="block">{data.payment}</span>
                    {data.paymentReference ? <span className="block break-all text-sm font-normal text-muted-foreground">{data.paymentReference}</span> : null}
                  </>
                }
              />
            </dl>
          </AdminSection>

          {data.follow && !data.follow.isParcel ? (
            <Fold title={data.follow.text ? `${w["ordering.send.byOthers"]}: ${data.follow.text}` : w["ordering.send.byOthers"]} about={w["ordering.send.byOthersAbout"]}>
              <TrackingForm data={data} words={w} busy={busy} />
            </Fold>
          ) : null}

          {data.canRefund ? (
            <Fold title={w["ordering.detail.refund"]} about={data.refundLeft}>
              <Form method="post" className="grid gap-5">
                <input type="hidden" name="intent" value="refund" />
                <Field label={w["ordering.detail.refundAmount"]}>{(ids) => <Input {...ids} name="amount" inputMode="decimal" defaultValue={data.refundDefault} required />}</Field>
                <Field label={w["ordering.detail.refundMethod"]}>
                  {(ids) => (
                    <Select {...ids} name="method" defaultValue={data.canStripeRefund ? "online" : "cash"}>
                      {data.canStripeRefund ? <option value="online">{w["ordering.method.online"]}</option> : null}
                      <option value="cash">{w["ordering.method.cash"]}</option>
                      <option value="card">{w["ordering.method.card"]}</option>
                      <option value="mobile">{data.mobileName}</option>
                    </Select>
                  )}
                </Field>
                {data.lines.some((line) => line.hasItem && line.left > 0) ? (
                  <fieldset className="grid gap-2.5">
                    <legend className="mb-2 text-sm font-semibold">{w["ordering.detail.refundLines"]}</legend>
                    {data.lines
                      .filter((line) => line.left > 0)
                      .map((line) => (
                        <label key={line.id} className="flex items-center justify-between gap-4 text-[0.9375rem]">
                          <span>{line.name}</span>
                          <Input type="number" name={`line:${line.id}`} min={0} max={line.left} defaultValue={0} className="h-9! w-20! shrink-0" />
                        </label>
                      ))}
                    <Checkbox name="restock" label={w["ordering.detail.restock"]} defaultChecked className="mt-1.5" />
                  </fieldset>
                ) : null}
                <Field label={w["ordering.detail.refundReason"]}>{(ids) => <Input {...ids} name="reason" maxLength={200} />}</Field>
                <Button tone="danger" disabled={busy} className="justify-self-start">
                  {w["ordering.detail.refund"]}
                </Button>
              </Form>
            </Fold>
          ) : null}

          {data.canCancel ? (
            <Fold title={w["ordering.detail.cancel"]}>
              <Form
                method="post"
                className="grid gap-5"
                onSubmit={(event) => {
                  if (!window.confirm(data.cancelConfirm)) event.preventDefault();
                }}
              >
                <input type="hidden" name="intent" value="cancel" />
                <Field label={w["ordering.detail.cancelReason"]}>{(ids) => <Input {...ids} name="reason" maxLength={300} />}</Field>
                <Button tone="danger" disabled={busy} className="justify-self-start">
                  {w["ordering.detail.cancel"]}
                </Button>
              </Form>
            </Fold>
          ) : null}
        </div>
      </div>
    </AdminPage>
  );
}

type Data = ReturnType<typeof useLoaderData<typeof loader>>;

/** Changes how to follow an order that's under way or gone. */
function TrackingForm({ data, words: w, busy, tells = false, className = "" }: { readonly data: Data; readonly words: Data["words"]; readonly busy: boolean; readonly tells?: boolean; readonly className?: string }) {
  const tracking = data.follow?.tracking ?? null;
  return (
    <Form key={JSON.stringify(tracking)} method="post" className={`grid gap-5 ${className}`}>
      <input type="hidden" name="intent" value="track" />
      <TrackingFields carriers={data.carriers} tracking={tracking} start={data.follow?.isParcel ? "" : OTHER_CARRIER} words={w} />
      {tells ? <Checkbox name="tell" label={w["ordering.send.tell"]} /> : null}
      <Button tone="secondary" disabled={busy} className="justify-self-start">
        {w["ordering.send.save"]}
      </Button>
    </Form>
  );
}

function SlipLink({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <a href={`${href}?print=1`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
      <IconPrinter className="size-4" />
      {label}
    </a>
  );
}

function Reach({ icon, children }: { readonly icon: ReactNode; readonly children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3 leading-snug">
      <span className="text-muted-foreground">{icon}</span>
      <span>{children}</span>
    </li>
  );
}

function Detail({ label, value }: { readonly label: string; readonly value: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 border-b border-border py-3 last:border-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

/** Something rarely done, folded away until it's needed. */
function Fold({ title, about, children }: { readonly title: string; readonly about?: string; readonly children: ReactNode }) {
  return (
    <details className="group rounded-[min(var(--radius-card),1rem)] border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="font-bold">{title}</span>
        <IconChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-6 sm:px-6">
        {about ? <p className="mb-5 text-sm text-muted-foreground">{about}</p> : null}
        {children}
      </div>
    </details>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

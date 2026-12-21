// One order, for staff: the customer's details, what's in it, the payments
// and everything that happened to it. Move it on, cancel it, or refund it.
import type { ReactNode } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { currencyDigits, phoneHref } from "../../../core/index.js";
import { formMoney, formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, Checkbox, Field, formatPrice, Input, Notice, Select } from "../../../ui/index.js";
import {
  advanceOrder,
  cancelOrder,
  directionsUrl,
  expireCheckoutSession,
  getOrder,
  listEvents,
  listPayments,
  nextStatuses,
  orderingConfig,
  paymentText,
  problemText,
  recordRefund,
  refundPayment,
  stripeKeys,
  whenText,
  type OrderStatus,
  type PaymentMethod,
} from "../server.js";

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
  "ordering.order.items",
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
  const at = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : site.t(`ordering.method.${name}`));
  const canRefund = staff.permissions.has("ordering.refunds");
  const refundable = order.paidMinor - order.refundedMinor;
  const totals: Array<{ label: string; value: string; strong?: boolean }> = [{ label: site.t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) totals.push({ label: site.t("ordering.totals.discount"), value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) totals.push({ label: site.t("ordering.totals.delivery"), value: money(order.deliveryMinor) });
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
    statusText: site.t(`ordering.status.${order.status}`),
    isTest: order.isTest,
    fulfillment: site.t(`ordering.fulfillment.${order.fulfillment}`),
    customer: order.customerName,
    phone: order.customerPhone,
    phoneHref: order.customerPhone ? phoneHref(order.customerPhone) : null,
    email: order.customerEmail,
    address: order.fulfillment === "delivery" ? [order.address, order.addressDetails].filter(Boolean).join(", ") : null,
    directions: order.fulfillment === "delivery" ? directionsUrl(order) : null,
    notes: order.notes,
    when: order.promisedAt ? whenText(site, order.promisedAt) : null,
    payment: `${paymentText(site, order)}${order.stripePayment ? ` · ${order.stripePayment}` : ""}`,
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      quantity: line.quantity,
      refunded: line.refundedQuantity,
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
      label: `${payment.kind === "refund" ? `${site.t("ordering.status.refund")}: ` : ""}${method(payment.method)}${payment.reference ? ` · ${payment.reference}` : ""}`,
      amount: `${payment.kind === "refund" ? "−" : ""}${money(payment.amountMinor)}`,
      when: at.format(new Date(payment.createdAt)),
      by: payment.staffLabel,
    })),
    events: events.map((event) => ({
      id: event.id,
      what: site.t(`ordering.status.${event.status}`),
      note: event.note && !/^(card|in_store|paid|till|collected)$/.test(event.note) ? event.note : null,
      who: event.actor,
      when: at.format(new Date(event.createdAt)),
    })),
    next: nextStatuses(order.status, order.fulfillment),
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
  return (
    <AdminPage
      title={data.title}
      description={data.statusText}
      back={{ href: data.backHref, label: w["ordering.detail.back"] }}
      actions={
        data.receiptHref ? (
          <Link to={`${data.receiptHref}?print=1`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
            {w["ordering.detail.print"]}
          </Link>
        ) : null
      }
    >
      {result ? <Notice tone={result.ok ? "success" : "danger"}>{result.message}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Badge tone="primary">{data.statusText}</Badge>
        <Badge>{data.fulfillment}</Badge>
        {data.isTest ? <Badge>{w["ordering.board.test"]}</Badge> : null}
      </div>

      {data.next.length > 0 ? (
        <Form method="post" className="flex flex-wrap gap-2">
          <input type="hidden" name="intent" value="advance" />
          {data.next.map((to) => (
            <Button key={to} name="to" value={to} disabled={busy}>
              {w[`ordering.action.${to}` as "ordering.action.accepted"]}
            </Button>
          ))}
        </Form>
      ) : null}

      <AdminSection title={w["ordering.field.customer"]}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label={w["ordering.field.customer"]} value={data.customer} />
          {data.phone ? (
            <Detail
              label={w["ordering.field.phone"]}
              value={
                <a href={data.phoneHref ?? undefined} className="text-primary underline-offset-4 hover:underline">
                  {data.phone}
                </a>
              }
            />
          ) : null}
          {data.email ? <Detail label={w["ordering.field.email"]} value={data.email} /> : null}
          {data.when ? <Detail label={w["ordering.field.when"]} value={data.when} /> : null}
          {data.address ? (
            <Detail
              label={w["ordering.field.address"]}
              value={
                <>
                  {data.address}{" "}
                  {data.directions ? (
                    <a href={data.directions} target="_blank" rel="noopener" className="text-primary underline-offset-4 hover:underline">
                      {w["ordering.detail.directions"]}
                    </a>
                  ) : null}
                </>
              }
            />
          ) : null}
          <Detail label={w["ordering.field.payment"]} value={data.payment} />
          {data.notes ? <Detail label={w["ordering.field.notes"]} value={data.notes} /> : null}
        </dl>
      </AdminSection>

      <AdminSection title={w["ordering.order.items"]}>
        <ul className="flex flex-col divide-y divide-border text-sm">
          {data.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3 py-2">
              <span>
                <span className="font-medium">
                  {line.quantity} × {line.name}
                </span>
                {line.refunded > 0 ? <span className="ml-2 text-xs text-danger">−{line.refunded}</span> : null}
                {line.options ? <span className="block text-xs text-muted-foreground">{line.options}</span> : null}
                {line.notes ? <span className="block text-xs italic text-muted-foreground">{line.notes}</span> : null}
                {line.bin ? <span className="block text-xs text-muted-foreground">{line.bin}</span> : null}
              </span>
              <span>{line.total}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 flex flex-col gap-1 border-t border-border pt-3 text-sm">
          {data.totals.map((row) => (
            <div key={row.label} className={`flex justify-between ${row.strong ? "font-semibold" : "text-muted-foreground"}`}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </AdminSection>

      {data.payments.length > 0 ? (
        <AdminSection title={w["ordering.detail.payments"]}>
          <ul className="flex flex-col gap-1 text-sm">
            {data.payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {payment.label} <span className="text-muted-foreground">· {payment.when}{payment.by ? ` · ${payment.by}` : ""}</span>
                </span>
                <span className="font-medium">{payment.amount}</span>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {data.canRefund ? (
        <AdminSection title={w["ordering.detail.refund"]} description={data.refundLeft}>
          <Form method="post" className="grid gap-4 sm:grid-cols-2">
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
              <fieldset className="flex flex-col gap-2 sm:col-span-2">
                <legend className="mb-1 text-sm font-medium">{w["ordering.detail.refundLines"]}</legend>
                {data.lines
                  .filter((line) => line.left > 0)
                  .map((line) => (
                    <label key={line.id} className="flex items-center justify-between gap-3 text-sm">
                      <span>{line.name}</span>
                      <input type="number" name={`line:${line.id}`} min={0} max={line.left} defaultValue={0} className="w-20 rounded-lg border border-border bg-card px-2 py-1" />
                    </label>
                  ))}
                <Checkbox name="restock" label={w["ordering.detail.restock"]} defaultChecked />
              </fieldset>
            ) : null}
            <Field label={`${w["ordering.detail.refundReason"]}`} className="sm:col-span-2">
              {(ids) => <Input {...ids} name="reason" maxLength={200} />}
            </Field>
            <Button tone="danger" disabled={busy} className="sm:col-span-2 sm:justify-self-start">
              {w["ordering.detail.refund"]}
            </Button>
          </Form>
        </AdminSection>
      ) : null}

      {data.canCancel ? (
        <AdminSection title={w["ordering.detail.cancel"]}>
          <Form
            method="post"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              if (!window.confirm(data.cancelConfirm)) event.preventDefault();
            }}
          >
            <input type="hidden" name="intent" value="cancel" />
            <Field label={w["ordering.detail.cancelReason"]} className="flex-1">
              {(ids) => <Input {...ids} name="reason" maxLength={300} />}
            </Field>
            <Button tone="danger" disabled={busy}>
              {w["ordering.detail.cancel"]}
            </Button>
          </Form>
        </AdminSection>
      ) : null}

      <AdminSection title={w["ordering.detail.timeline"]}>
        <ol className="flex flex-col gap-2 text-sm">
          {data.events.map((event) => (
            <li key={event.id} className="flex flex-wrap gap-x-2">
              <span className="font-medium">{event.what}</span>
              {event.note ? <span>· {event.note}</span> : null}
              <span className="text-muted-foreground">
                · {event.when}
                {event.who ? ` · ${event.who}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </AdminSection>
    </AdminPage>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

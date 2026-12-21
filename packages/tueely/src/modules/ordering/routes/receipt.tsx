// A receipt, for the customer's link or the till's printer: what was sold,
// the totals, and how it was paid, with any change.
import { useEffect } from "react";
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { formatAddress } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { buttonClass, formatPrice, STAFF_PAGE } from "../../../ui/index.js";
import { getOrderByToken, listPayments, orderingConfig, receiptLabel } from "../server.js";

// Printed on its own, without the site's header and footer.
export const handle = STAFF_PAGE;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const order = await getOrderByToken(db, params.token ?? "");
  if (!order) throw new Response(site.t("ordering.problem.notFound"), { status: 404 });
  const [payments, config] = await Promise.all([listPayments(db, order.id), orderingConfig(tueely)]);
  const { currency, locale, timezone } = site.site;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : site.t(`ordering.method.${name}`));
  const totals: Array<{ label: string; value: string; strong?: boolean }> = [{ label: site.t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) totals.push({ label: `${site.t("ordering.totals.discount")}${order.discountReason ? ` (${order.discountReason})` : ""}`, value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) totals.push({ label: site.t("ordering.totals.delivery"), value: money(order.deliveryMinor) });
  if (order.taxMinor > 0) totals.push({ label: site.t(order.taxIncluded ? "ordering.totals.taxIncluded" : "ordering.totals.tax", { label: config.taxLabel }), value: money(order.taxMinor) });
  if (order.tipMinor > 0) totals.push({ label: site.t("ordering.totals.tip"), value: money(order.tipMinor) });
  totals.push({ label: site.t("ordering.totals.total"), value: money(order.totalMinor), strong: true });

  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.receipt.title") }),
    business: site.site.name,
    address: site.site.contact?.address ? formatAddress(site.site.contact.address) : null,
    phone: site.site.contact?.phone ?? null,
    header: config.receiptHeader,
    footer: config.receiptFooter || site.t("ordering.receipt.thanks"),
    number: order.receiptNo !== null ? site.t("ordering.receipt.number", { number: receiptLabel(order.receiptNo) }) : site.t("ordering.receipt.order", { code: order.code }),
    when: when.format(new Date(order.paidAt ?? order.createdAt)),
    servedBy: order.channel === "counter" && order.staffLabel ? site.t("ordering.receipt.servedBy", { name: order.staffLabel }) : null,
    customer: order.customerName || null,
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      detail: line.options.map((option) => option.name).join(", "),
      quantity: line.quantity,
      unit: money(line.unitPriceMinor),
      total: money(line.lineTotalMinor),
      refunded: line.refundedQuantity,
    })),
    totals,
    payments: payments.map((payment) => ({
      id: payment.id,
      label: `${payment.kind === "refund" ? `${site.t("ordering.status.refund")}, ` : ""}${method(payment.method)}${payment.reference ? ` ${payment.reference}` : ""}`,
      amount: payment.kind === "refund" ? `−${money(payment.amountMinor)}` : money(payment.amountMinor),
      tendered: payment.tenderedMinor !== null && (payment.changeMinor ?? 0) > 0 ? money(payment.tenderedMinor) : null,
      change: (payment.changeMinor ?? 0) > 0 ? money(payment.changeMinor ?? 0) : null,
    })),
    words: { print: site.t("ordering.receipt.print"), tendered: site.t("ordering.receipt.tendered"), change: site.t("ordering.receipt.change") },
    autoPrint: new URL(request.url).searchParams.has("print"),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ReceiptPage() {
  const data = useLoaderData<typeof loader>();
  useEffect(() => {
    if (data.autoPrint) window.print();
  }, [data.autoPrint]);
  return (
    <main className="mx-auto max-w-sm px-4 py-8 font-mono text-sm text-foreground print:max-w-none print:p-0">
      <header className="text-center">
        <p className="text-base font-bold">{data.business}</p>
        {data.address ? <p>{data.address}</p> : null}
        {data.phone ? <p>{data.phone}</p> : null}
        {data.header ? <p className="mt-1 whitespace-pre-line">{data.header}</p> : null}
      </header>
      <div className="my-3 border-t border-dashed border-foreground/40" />
      <p>{data.number}</p>
      <p>{data.when}</p>
      {data.servedBy ? <p>{data.servedBy}</p> : null}
      {data.customer ? <p>{data.customer}</p> : null}
      <div className="my-3 border-t border-dashed border-foreground/40" />
      <ul className="flex flex-col gap-1">
        {data.lines.map((line) => (
          <li key={line.id}>
            <div className="flex justify-between gap-2">
              <span>{line.name}</span>
              <span>{line.total}</span>
            </div>
            <div className="text-xs opacity-70">
              {line.quantity} × {line.unit}
              {line.detail ? ` · ${line.detail}` : ""}
              {line.refunded > 0 ? ` · −${line.refunded}` : ""}
            </div>
          </li>
        ))}
      </ul>
      <div className="my-3 border-t border-dashed border-foreground/40" />
      <dl className="flex flex-col gap-0.5">
        {data.totals.map((row) => (
          <div key={row.label} className={`flex justify-between ${row.strong ? "text-base font-bold" : ""}`}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {data.payments.length > 0 ? (
        <>
          <div className="my-3 border-t border-dashed border-foreground/40" />
          <ul className="flex flex-col gap-0.5">
            {data.payments.map((payment) => (
              <li key={payment.id}>
                <div className="flex justify-between gap-2">
                  <span>{payment.label}</span>
                  <span>{payment.amount}</span>
                </div>
                {payment.tendered ? (
                  <div className="flex justify-between text-xs">
                    <span>{data.words.tendered}</span>
                    <span>{payment.tendered}</span>
                  </div>
                ) : null}
                {payment.change ? (
                  <div className="flex justify-between text-xs">
                    <span>{data.words.change}</span>
                    <span>{payment.change}</span>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="my-3 border-t border-dashed border-foreground/40" />
      <p className="whitespace-pre-line text-center">{data.footer}</p>
      <div className="mt-6 text-center print:hidden">
        <button type="button" className={buttonClass("secondary", "md")} onClick={() => window.print()}>
          {data.words.print}
        </button>
      </div>
    </main>
  );
}

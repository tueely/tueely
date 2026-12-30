// A receipt, for the customer's link or the till's printer: what was sold,
// the totals, and how it was paid, with any change.
import { useEffect } from "react";
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { dateFormat, formatAddress, formatPhone, localeRegion } from "../../../core/index.js";
import { getPageMeta, getTueely, publicName } from "../../../server/index.js";
import { buttonClass, formatPrice, IconPrinter, STAFF_PAGE } from "../../../ui/index.js";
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
  const when = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const method = (name: string) => (name === "mobile" ? config.mobileMoneyName : site.t(`ordering.method.${name}`));
  const paidWith = (kind: string, how: string) => (kind === "refund" ? site.t("ordering.receipt.refunded", { method: how }) : how);
  const totals: Array<{ label: string; value: string; strong?: boolean }> = [{ label: site.t("ordering.totals.subtotal"), value: money(order.subtotalMinor) }];
  if (order.discountMinor > 0) totals.push({ label: `${site.t("ordering.totals.discount")}${order.discountReason ? ` (${order.discountReason})` : ""}`, value: `−${money(order.discountMinor)}` });
  if (order.deliveryMinor > 0) totals.push({ label: site.t(order.shipping ? "ordering.totals.shipping" : "ordering.totals.delivery"), value: money(order.deliveryMinor) });
  if (order.taxMinor > 0) totals.push({ label: site.t(order.taxIncluded ? "ordering.totals.taxIncluded" : "ordering.totals.tax", { label: config.taxLabel }), value: money(order.taxMinor) });
  if (order.tipMinor > 0) totals.push({ label: site.t("ordering.totals.tip"), value: money(order.tipMinor) });
  totals.push({ label: site.t("ordering.totals.total"), value: money(order.totalMinor), strong: true });

  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.receipt.title") }),
    business: site.site.name,
    address: site.site.contact?.address ? formatAddress(site.site.contact.address) : null,
    phone: site.site.contact?.phone ? formatPhone(site.site.contact.phone, localeRegion(locale)) : null,
    header: config.receiptHeader,
    footer: config.receiptFooter || site.t("ordering.receipt.thanks"),
    number: order.receiptNo !== null ? site.t("ordering.receipt.number", { number: receiptLabel(order.receiptNo) }) : site.t("ordering.receipt.order", { code: order.code }),
    when: when.format(new Date(order.paidAt ?? order.createdAt)),
    servedBy: order.channel === "counter" && publicName(order.staffLabel) ? site.t("ordering.receipt.servedBy", { name: publicName(order.staffLabel) }) : null,
    customer: order.customerName || null,
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      detail: line.options.map((option) => option.name).join(", "),
      quantity: line.quantity,
      unit: money(line.unitPriceMinor),
      total: money(line.lineTotalMinor),
      refunded: line.refundedQuantity > 0 ? site.t("ordering.detail.refundedCount", { count: line.refundedQuantity }) : null,
    })),
    totals,
    payments: payments.map((payment) => ({
      id: payment.id,
      label: paidWith(payment.kind, `${method(payment.method)}${payment.reference ? ` ${payment.reference}` : ""}`),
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
  const rule = <div aria-hidden="true" className="my-4 border-t-2 border-dashed border-foreground/30 print:my-3 print:border-t print:border-black" />;
  return (
    <main className="min-h-dvh bg-muted px-4 py-10 print:min-h-0 print:bg-white print:p-0">
      <article className="receipt-edge type-figures mx-auto max-w-sm bg-card px-7 pb-12 pt-9 text-[0.9375rem] leading-snug text-foreground print:max-w-none print:p-0 print:text-black print:[mask:none]">
        <header className="grid justify-items-center gap-0.5 text-center">
          <h1 className="display-md mb-2">{data.business}</h1>
          {data.address ? <p>{data.address}</p> : null}
          {data.phone ? <p>{data.phone}</p> : null}
          {data.header ? <p className="mt-1.5 whitespace-pre-line">{data.header}</p> : null}
        </header>
        {rule}
        <div className="flex flex-wrap justify-between gap-x-4">
          <p className="font-bold">{data.number}</p>
          <p>{data.when}</p>
        </div>
        {data.servedBy ? <p>{data.servedBy}</p> : null}
        {data.customer ? <p>{data.customer}</p> : null}
        {rule}
        <ul className="grid gap-2.5">
          {data.lines.map((line) => (
            <li key={line.id}>
              <div className="flex justify-between gap-4 font-semibold">
                <span>{line.name}</span>
                <span>{line.total}</span>
              </div>
              <p className="text-sm opacity-75">
                {line.quantity} × {line.unit}
              </p>
              {line.detail ? <p className="text-sm opacity-75">{line.detail}</p> : null}
              {line.refunded ? <p className="text-sm font-semibold">{line.refunded}</p> : null}
            </li>
          ))}
        </ul>
        {rule}
        <dl className="grid gap-1">
          {data.totals.map((row) => (
            <div key={row.label} className={`flex items-baseline justify-between gap-4 ${row.strong ? "mt-1.5 text-xl font-bold" : ""}`}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        {data.payments.length > 0 ? (
          <>
            {rule}
            <dl className="grid gap-1">
              {data.payments.flatMap((payment) =>
                [
                  { label: payment.label, value: payment.amount },
                  { label: data.words.tendered, value: payment.tendered },
                  { label: data.words.change, value: payment.change },
                ].map((row, index) =>
                  row.value ? (
                    <div key={`${payment.id}-${index}`} className={`flex justify-between gap-4 ${index > 0 ? "text-sm opacity-75" : ""}`}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ) : null,
                ),
              )}
            </dl>
          </>
        ) : null}
        {rule}
        <p className="whitespace-pre-line text-center font-semibold">{data.footer}</p>
      </article>
      <div className="mt-8 text-center print:hidden">
        <button type="button" className={buttonClass("primary", "lg")} onClick={() => window.print()}>
          <IconPrinter className="size-5" />
          {data.words.print}
        </button>
      </div>
    </main>
  );
}

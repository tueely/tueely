// The emails about an order: to the business when one comes in, to the
// customer so they can find their order again, and once more when a parcel
// is on its way to them.
import { formatPhone, localeRegion } from "../../core/index.js";
import { sendMail, type TueelyServerContext } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";
import { getOrder, type OrderWithLines } from "./orders.js";
import { addressText, shippingText, paymentText, whenText } from "./text.js";

/** What was ordered, a line each: "2 × Lemonade (Large)". */
function linesText({ site }: TueelyServerContext, order: OrderWithLines): string {
  const { currency, locale } = site.site;
  return order.lines
    .map((line) => `${line.quantity} × ${line.name}${line.options.length > 0 ? ` (${line.options.map((option) => option.name).join(", ")})` : ""}, ${formatPrice(line.lineTotalMinor, currency, locale)}`)
    .join("\n");
}

/** Tells both sides about an order that's been placed, and paid for when it's paid online. */
export function mailAboutOrder(tueely: TueelyServerContext, order: OrderWithLines): void {
  const { site } = tueely;
  const { currency, locale } = site.site;
  const total = formatPrice(order.totalMinor, currency, locale);
  const facts = [
    { label: site.t("ordering.mail.items"), value: linesText(tueely, order) },
    { label: site.t("ordering.totals.total"), value: total },
    { label: site.t("ordering.checkout.pay"), value: order.paidMinor > 0 ? site.t("ordering.order.paid", { amount: formatPrice(order.paidMinor, currency, locale) }) : paymentText(site, order) },
    { label: site.t(`ordering.fulfillment.${order.fulfillment}`), value: order.promisedAt ? whenText(site, order.promisedAt) : shippingText(order) },
    { label: site.t("core.address"), value: addressText(site, order, "\n") },
  ];
  sendMail(tueely, "ordering.received", {
    values: { code: order.code, total, name: order.customerName },
    replyTo: order.customerEmail,
    rows: [
      { label: site.t("ordering.checkout.name"), value: order.customerName },
      { label: site.t("core.phone"), value: order.customerPhone && formatPhone(order.customerPhone, localeRegion(locale)) },
      { label: site.t("core.email"), value: order.customerEmail },
      ...facts,
    ],
    quote: order.notes,
    href: site.admin ? site.href("ordering.adminOrder", { id: order.id }) : undefined,
  });
  if (order.customerEmail) {
    sendMail(tueely, "ordering.confirmation", {
      to: order.customerEmail,
      name: order.customerName,
      values: { code: order.code },
      rows: facts,
      href: site.href("ordering.order", { token: order.token }),
    });
  }
}

/** The same, for one that has just been paid for. */
export async function mailAboutPaidOrder(tueely: TueelyServerContext, orderId: string): Promise<void> {
  const order = await getOrder(tueely.db, orderId);
  if (order) mailAboutOrder(tueely, order);
}

/** Tells a customer that their parcel has left, and how to follow it. */
export function mailAboutParcel(tueely: TueelyServerContext, order: OrderWithLines): void {
  if (!order.customerEmail) return;
  const { site } = tueely;
  sendMail(tueely, "ordering.sent", {
    to: order.customerEmail,
    name: order.customerName,
    values: { code: order.code },
    rows: [
      { label: site.t("ordering.tracking.carrier"), value: order.tracking?.carrier },
      { label: site.t("ordering.tracking.number"), value: order.tracking?.number },
      { label: site.t("ordering.shipping.takes"), value: order.shipping?.takes },
      { label: site.t("core.address"), value: addressText(site, order, "\n") },
      { label: site.t("ordering.mail.items"), value: linesText(tueely, order) },
    ],
    href: order.tracking?.url || undefined,
  });
}

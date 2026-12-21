// The till, full screen: ring up a sale from the catalog (search, tap or
// scan a barcode), take cash, card or mobile money, split if needed, and
// print the receipt. Also takes payment for online orders paid in store,
// and gives refunds. A sale sent twice (a tap repeated, a retry after the
// connection dropped) is recorded once.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { StaffScreen, wordsFor } from "../../../admin/index.js";
import { staffScreen } from "../../../admin/server.js";
import { addDays, currencyDigits, localDate, parseAmount, zonedTime } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, formatPrice, Input, Notice, STAFF_PAGE } from "../../../ui/index.js";
import { listTillItems } from "../../catalog/server.js";
import { computeTotals, cashSuggestions } from "../pricing.js";
import {
  collectOrder,
  discountAmount,
  listCollectable,
  listOrders,
  orderingConfig,
  problemText,
  receiptLabel,
  recordSale,
  refundInPerson,
  type SaleInput,
  type TillMethod,
  type TillPaymentInput,
} from "../server.js";
import { ChoicesDialog, ORDERING_UI_WORDS } from "../ui.js";

export const handle = STAFF_PAGE;

export const meta: MetaFunction = () => [{ name: "robots", content: "noindex, nofollow" }];

const WORDS = [
  "ordering.till.title",
  "ordering.till.search",
  "ordering.till.noMatch",
  "ordering.till.sale",
  "ordering.till.empty",
  "ordering.till.custom",
  "ordering.till.customName",
  "ordering.till.customPrice",
  "ordering.till.add",
  "ordering.till.discount",
  "ordering.till.discountAmount",
  "ordering.till.discountPercent",
  "ordering.till.discountReason",
  "ordering.till.removeDiscount",
  "ordering.till.customer",
  "ordering.till.total",
  "ordering.till.pay",
  "ordering.till.tendered",
  "ordering.till.exact",
  "ordering.till.reference",
  "ordering.till.splitAdd",
  "ordering.till.complete",
  "ordering.till.newSale",
  "ordering.till.printReceipt",
  "ordering.till.collect",
  "ordering.till.collectNone",
  "ordering.till.takePayment",
  "ordering.till.receipts",
  "ordering.till.refund",
  "ordering.till.approvalPin",
  "ordering.till.approve",
  "ordering.till.cancel",
  "ordering.till.clear",
  "ordering.till.saving",
  "ordering.till.offline",
  "ordering.method.cash",
  "ordering.method.card",
  "ordering.detail.refundAmount",
  "ordering.detail.restock",
  "ordering.detail.refundReason",
  "ordering.totals.subtotal",
  "ordering.totals.discount",
  "ordering.checkout.name",
  "ordering.checkout.phone",
  "core.admin.optional",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.till");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { currency, locale, timezone } = site.site;
  const today = localDate(Date.now(), timezone);
  const [items, collectable, recent, config] = await Promise.all([
    listTillItems(db),
    listCollectable(tueely),
    listOrders(db, { status: "paid", from: new Date(zonedTime(addDays(today, -1), 0, timezone)).toISOString(), limit: 40, includeTests: true }),
    orderingConfig(tueely),
  ]);
  return {
    frame: staffScreen(context, staff),
    words: { ...wordsFor(site.t, WORDS), ...wordsFor(site.t, ORDERING_UI_WORDS), mobile: config.mobileMoneyName },
    taxLine: config.pricing.taxIncluded ? site.t("ordering.totals.taxIncluded", { label: config.taxLabel }) : site.t("ordering.totals.tax", { label: config.taxLabel }),
    pricing: { ...config.pricing, tips: false, delivery: null },
    currency,
    locale,
    digits: currencyDigits(currency),
    canDiscount: staff.permissions.has("ordering.discounts"),
    canRefund: staff.permissions.has("ordering.refunds"),
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      priceMinor: item.priceMinor,
      isTaxable: item.isTaxable,
      codes: [item.sku, item.barcode].filter((code): code is string => Boolean(code)),
      category: item.categoryName ?? "",
      stock: item.stockCount,
      isSoldOut: false,
      groups: item.groups,
    })),
    collectable: collectable.map((order) => ({
      id: order.id,
      code: order.code,
      customer: order.customerName,
      totalMinor: order.totalMinor,
      status: site.t(`ordering.status.${order.status}`),
      lines: order.lines.map((line) => `${line.quantity} × ${line.name}`).join(", "),
    })),
    recent: recent.map((order) => ({
      id: order.id,
      label: order.receiptNo !== null ? receiptLabel(order.receiptNo) : order.code,
      when: new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: timezone }).format(new Date(order.paidAt ?? order.createdAt)),
      totalMinor: order.totalMinor,
      refundableMinor: order.paidMinor - order.refundedMinor,
      subtotalMinor: order.subtotalMinor,
      receiptHref: site.href("ordering.receipt", { token: order.token }),
      lines: order.lines.map((line) => ({ id: line.id, name: line.name, unitPriceMinor: line.unitPriceMinor, left: line.quantity - line.refundedQuantity, hasItem: line.itemId !== null })),
    })),
  };
}

type ActionResult =
  | { readonly ok: true; readonly done: string; readonly change: string | null; readonly receiptHref: string | null }
  | { readonly ok: false; readonly message: string; readonly needsApproval?: boolean };

export async function action({ context, request }: ActionFunctionArgs): Promise<ActionResult> {
  const staff = await requireStaff(context, request, "ordering.till");
  const tueely = getTueely(context);
  const { site } = tueely;
  const { currency, locale } = site.site;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, message: site.t("ordering.till.problem.incomplete") };
  }
  const payments = Array.isArray(body.payments) ? (body.payments as TillPaymentInput[]) : [];
  if (body.intent === "sale") {
    const config = await orderingConfig(tueely);
    const result = await recordSale(tueely, config, request, staff, body.sale as SaleInput);
    if (!result.ok) return { ok: false, message: problemText(site, result.problem), ...(result.needsApproval ? { needsApproval: true } : {}) };
    return {
      ok: true,
      done: site.t("ordering.till.done", { number: receiptLabel(result.receiptNo) }),
      change: result.changeMinor > 0 ? site.t("ordering.till.giveChange", { amount: formatPrice(result.changeMinor, currency, locale) }) : null,
      receiptHref: site.href("ordering.receipt", { token: result.token }),
    };
  }
  if (body.intent === "collect") {
    const result = await collectOrder(tueely, staff, { clientRef: String(body.clientRef ?? ""), orderId: String(body.orderId ?? ""), payments });
    if (!result.ok) return { ok: false, message: problemText(site, result.problem) };
    return {
      ok: true,
      done: site.t("ordering.till.done", { number: receiptLabel(result.receiptNo) }),
      change: result.changeMinor > 0 ? site.t("ordering.till.giveChange", { amount: formatPrice(result.changeMinor, currency, locale) }) : null,
      receiptHref: site.href("ordering.receipt", { token: result.token }),
    };
  }
  if (body.intent === "refund") {
    const refund = body.refund as Record<string, unknown>;
    const result = await refundInPerson(tueely, request, staff, {
      orderId: String(refund.orderId ?? ""),
      amountMinor: Number(refund.amountMinor),
      lines: Array.isArray(refund.lines) ? (refund.lines as Array<{ lineId: string; quantity: number }>) : [],
      method: String(refund.method ?? "") as TillMethod,
      reference: String(refund.reference ?? ""),
      restock: refund.restock === true,
      reason: String(refund.reason ?? ""),
      ...(typeof refund.approvalPin === "string" && refund.approvalPin ? { approvalPin: refund.approvalPin } : {}),
    });
    if (!result.ok) return { ok: false, message: problemText(site, result.problem), ...(result.needsApproval ? { needsApproval: true } : {}) };
    return { ok: true, done: site.t("ordering.detail.refundDone"), change: null, receiptHref: null };
  }
  return { ok: false, message: site.t("ordering.till.problem.incomplete") };
}

type Data = Awaited<ReturnType<typeof loader>>;
type TillItem = Data["items"][number];
interface SaleLine {
  readonly key: string;
  readonly itemId: string | null;
  readonly name: string;
  readonly detail: string;
  readonly optionIds: readonly string[];
  readonly unitPriceMinor: number;
  readonly isTaxable: boolean;
  readonly quantity: number;
}
interface PaymentRow {
  readonly method: TillMethod;
  readonly amount: string;
  readonly tendered: string;
  readonly reference: string;
}

const newRef = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replaceAll(/[^A-Za-z0-9_-]/g, "");

export default function TillPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w, currency, locale, digits } = data;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const toText = (minor: number) => (minor / 10 ** digits).toFixed(digits);
  const toMinor = (text: string) => parseAmount(text, digits);
  const [tab, setTab] = useState<"sale" | "collect" | "refund">("sale");
  const revalidator = useRevalidator();

  return (
    <StaffScreen
      frame={data.frame}
      title={w["ordering.till.title"]}
      actions={
        <span className="flex gap-1">
          {(["sale", "collect", "refund"] as const).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                setTab(name);
                if (name !== "sale") void revalidator.revalidate();
              }}
              className={buttonClass(tab === name ? "primary" : "ghost", "sm")}
            >
              {name === "sale" ? w["ordering.till.sale"] : name === "collect" ? `${w["ordering.till.collect"]} (${data.collectable.length})` : w["ordering.till.receipts"]}
            </button>
          ))}
        </span>
      }
    >
      {tab === "sale" ? <SalePanel data={data} money={money} toText={toText} toMinor={toMinor} /> : null}
      {tab === "collect" ? <CollectPanel data={data} money={money} toText={toText} toMinor={toMinor} /> : null}
      {tab === "refund" ? <RefundPanel data={data} money={money} toText={toText} toMinor={toMinor} /> : null}
    </StaffScreen>
  );
}

interface PanelProps {
  readonly data: Data;
  readonly money: (minor: number) => string;
  readonly toText: (minor: number) => string;
  readonly toMinor: (text: string) => number | null;
}

function SalePanel({ data, money, toText, toMinor }: PanelProps) {
  const { words: w } = data;
  const fetcher = useFetcher<typeof action>();
  const [ref, setRef] = useState(newRef);
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [search, setSearch] = useState("");
  const [choosing, setChoosing] = useState<TillItem | null>(null);
  const [custom, setCustom] = useState({ name: "", price: "" });
  const [discount, setDiscount] = useState<{ kind: "amount" | "percent"; value: string; reason: string } | null>(null);
  const [customer, setCustomer] = useState({ name: "", phone: "" });
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [pin, setPin] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const result = fetcher.data;
  const done = result?.ok === true;

  const found = useMemo(() => {
    const text = search.trim().toLowerCase();
    if (!text) return data.items.slice(0, 48);
    return data.items.filter((item) => item.name.toLowerCase().includes(text) || item.codes.some((code) => code.toLowerCase() === text)).slice(0, 48);
  }, [search, data.items]);

  const add = (line: Omit<SaleLine, "key" | "quantity">, quantity = 1) =>
    setLines((current) => {
      const key = `${line.itemId ?? line.name}|${[...line.optionIds].sort().join("+")}|${line.unitPriceMinor}`;
      const index = current.findIndex((entry) => entry.key === key);
      if (index === -1) return [...current, { ...line, key, quantity }];
      return current.map((entry, at) => (at === index ? { ...entry, quantity: entry.quantity + quantity } : entry));
    });
  const pick = (item: TillItem) => {
    if (item.groups.some((group) => group.options.length > 0)) setChoosing(item);
    else add({ itemId: item.id, name: item.name, detail: "", optionIds: [], unitPriceMinor: item.priceMinor, isTaxable: item.isTaxable });
    setSearch("");
    searchBox.current?.focus();
  };

  const subtotal = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const discountInput: SaleInput["discount"] = discount
    ? discount.kind === "percent"
      ? { kind: "percent", value: Math.round(Number(discount.value.replace(",", ".")) * 100) || 0, reason: discount.reason }
      : { kind: "amount", value: toMinor(discount.value) ?? 0, reason: discount.reason }
    : null;
  const discountMinor = discountAmount(subtotal, discountInput);
  const totals = computeTotals({ lines, pricing: data.pricing, distanceKm: null, isDelivery: false, discountMinor });
  const paidSoFar = payments.reduce((sum, payment) => sum + (toMinor(payment.amount) ?? 0), 0);
  const remaining = totals.totalMinor - paidSoFar;

  const reset = () => {
    setLines([]);
    setDiscount(null);
    setCustomer({ name: "", phone: "" });
    setPayments([]);
    setPin("");
    setRef(newRef());
    fetcher.reset?.();
    searchBox.current?.focus();
  };

  const submit = () => {
    const sale: SaleInput = {
      clientRef: ref,
      lines: lines.map((line) => (line.itemId ? { itemId: line.itemId, quantity: line.quantity, optionIds: line.optionIds } : { name: line.name, priceMinor: line.unitPriceMinor, quantity: line.quantity })),
      discount: discountMinor > 0 ? discountInput : null,
      customerName: customer.name,
      customerPhone: customer.phone,
      payments: payments.map((payment) => ({
        method: payment.method,
        amountMinor: toMinor(payment.amount) ?? 0,
        tenderedMinor: payment.method === "cash" && payment.tendered ? toMinor(payment.tendered) : null,
        reference: payment.reference,
      })),
      ...(pin ? { approvalPin: pin } : {}),
    };
    fetcher.submit({ intent: "sale", sale } as never, { method: "post", encType: "application/json" });
  };

  if (done) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <p className="text-2xl font-semibold">{result.done}</p>
        {result.change ? <p className="rounded-card bg-success/10 px-6 py-4 text-3xl font-bold text-success">{result.change}</p> : null}
        <div className="flex gap-3">
          {result.receiptHref ? (
            <a href={`${result.receiptHref}?print=1`} target="_blank" rel="noopener" className={buttonClass("secondary", "lg")}>
              {w["ordering.till.printReceipt"]}
            </a>
          ) : null}
          <Button size="lg" onClick={reset} type="button" autoFocus>
            {w["ordering.till.newSale"]}
          </Button>
        </div>
      </div>
    );
  }

  const methodName = (method: TillMethod) => (method === "mobile" ? w.mobile : w[`ordering.method.${method}`]);
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_26rem]">
      <section className="flex flex-col gap-3">
        <Input
          ref={searchBox}
          autoFocus
          type="search"
          placeholder={w["ordering.till.search"]}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            const text = search.trim().toLowerCase();
            const exact = data.items.find((item) => item.codes.some((code) => code.toLowerCase() === text));
            const only = found.length === 1 ? found[0] : undefined;
            if (exact ?? only) pick((exact ?? only)!);
          }}
        />
        {found.length === 0 ? <p className="text-sm text-muted-foreground">{w["ordering.till.noMatch"]}</p> : null}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {found.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => pick(item)} className="flex h-full w-full flex-col items-start gap-1 rounded-card border border-border bg-card p-3 text-left text-sm hover:border-primary">
                <span className="font-medium text-foreground">{item.name}</span>
                <span className="text-muted-foreground">{money(item.priceMinor)}</span>
                {item.stock !== null ? <span className={`text-xs ${item.stock <= 0 ? "text-danger" : "text-muted-foreground"}`}>{item.stock}</span> : null}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex flex-wrap items-end gap-2 rounded-card border border-dashed border-border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            const price = toMinor(custom.price);
            if (!custom.name.trim() || price === null) return;
            add({ itemId: null, name: custom.name.trim(), detail: "", optionIds: [], unitPriceMinor: price, isTaxable: true });
            setCustom({ name: "", price: "" });
          }}
        >
          <span className="w-full text-xs font-medium text-muted-foreground">{w["ordering.till.custom"]}</span>
          <Input className="flex-1" placeholder={w["ordering.till.customName"]} value={custom.name} onChange={(event) => setCustom({ ...custom, name: event.target.value })} maxLength={120} />
          <Input className="w-28" placeholder={w["ordering.till.customPrice"]} inputMode="decimal" value={custom.price} onChange={(event) => setCustom({ ...custom, price: event.target.value })} />
          <Button tone="secondary" size="sm">
            {w["ordering.till.add"]}
          </Button>
        </form>
      </section>

      <aside className="flex flex-col gap-3 rounded-card border border-border bg-card p-4">
        <h2 className="text-lg font-semibold">{w["ordering.till.sale"]}</h2>
        {lines.length === 0 ? <p className="text-sm text-muted-foreground">{w["ordering.till.empty"]}</p> : null}
        <ul className="flex flex-col divide-y divide-border text-sm">
          {lines.map((line) => (
            <li key={line.key} className="flex items-center gap-2 py-2">
              <span className="flex-1">
                {line.name}
                {line.detail ? <span className="block text-xs text-muted-foreground">{line.detail}</span> : null}
              </span>
              <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setLines((all) => all.flatMap((entry) => (entry.key !== line.key ? [entry] : entry.quantity > 1 ? [{ ...entry, quantity: entry.quantity - 1 }] : [])))}>
                −
              </button>
              <span className="w-6 text-center">{line.quantity}</span>
              <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setLines((all) => all.map((entry) => (entry.key === line.key ? { ...entry, quantity: entry.quantity + 1 } : entry)))}>
                +
              </button>
              <span className="w-20 text-right">{money(line.unitPriceMinor * line.quantity)}</span>
            </li>
          ))}
        </ul>

        {lines.length > 0 ? (
          <>
            {discount ? (
              <div className="flex flex-col gap-2 rounded-lg bg-muted p-3 text-sm">
                <div className="flex gap-2">
                  <select value={discount.kind} onChange={(event) => setDiscount({ ...discount, kind: event.target.value as "amount" | "percent" })} className="rounded-lg border border-border bg-card px-2">
                    <option value="amount">{w["ordering.till.discountAmount"]}</option>
                    <option value="percent">{w["ordering.till.discountPercent"]}</option>
                  </select>
                  <Input inputMode="decimal" value={discount.value} onChange={(event) => setDiscount({ ...discount, value: event.target.value })} className="w-24" />
                  <button type="button" className="text-xs underline" onClick={() => setDiscount(null)}>
                    {w["ordering.till.removeDiscount"]}
                  </button>
                </div>
                <Input placeholder={w["ordering.till.discountReason"]} value={discount.reason} onChange={(event) => setDiscount({ ...discount, reason: event.target.value })} maxLength={120} />
              </div>
            ) : (
              <button type="button" className="self-start text-sm text-primary underline-offset-4 hover:underline" onClick={() => setDiscount({ kind: "amount", value: "", reason: "" })}>
                {w["ordering.till.discount"]}
              </button>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">{w["ordering.till.customer"]}</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input placeholder={w["ordering.checkout.name"]} value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} maxLength={80} />
                <Input placeholder={w["ordering.checkout.phone"]} type="tel" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} maxLength={40} />
              </div>
            </details>

            <dl className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>{w["ordering.totals.subtotal"]}</dt>
                <dd>{money(totals.subtotalMinor)}</dd>
              </div>
              {totals.discountMinor > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <dt>{w["ordering.totals.discount"]}</dt>
                  <dd>−{money(totals.discountMinor)}</dd>
                </div>
              ) : null}
              {totals.taxMinor > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <dt>{data.taxLine}</dt>
                  <dd>{money(totals.taxMinor)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between text-xl font-bold">
                <dt>{w["ordering.till.total"]}</dt>
                <dd>{money(totals.totalMinor)}</dd>
              </div>
            </dl>

            <Payments
              words={w}
              methodName={methodName}
              payments={payments}
              setPayments={setPayments}
              totalMinor={totals.totalMinor}
              remaining={remaining}
              money={money}
              toText={toText}
              digits={data.digits}
            />

            {result && !result.ok ? <Notice tone="danger">{result.message}</Notice> : null}
            {result && !result.ok && result.needsApproval ? (
              <Input type="password" inputMode="numeric" autoComplete="off" placeholder={w["ordering.till.approvalPin"]} value={pin} onChange={(event) => setPin(event.target.value)} maxLength={8} />
            ) : null}
            <div className="flex gap-2">
              <Button type="button" tone="ghost" onClick={reset}>
                {w["ordering.till.clear"]}
              </Button>
              <Button type="button" size="lg" className="flex-1" disabled={fetcher.state !== "idle" || (totals.totalMinor > 0 && remaining !== 0)} onClick={submit}>
                {fetcher.state !== "idle" ? w["ordering.till.saving"] : w["ordering.till.complete"]}
              </Button>
            </div>
          </>
        ) : null}
      </aside>

      {choosing ? (
        <ChoicesDialog
          item={choosing}
          words={w}
          currency={data.currency}
          locale={data.locale}
          onClose={() => setChoosing(null)}
          onAdd={(choice) => {
            add({ itemId: choosing.id, name: choosing.name, detail: choice.optionText, optionIds: choice.optionIds, unitPriceMinor: choice.unitPriceMinor, isTaxable: choosing.isTaxable }, choice.quantity);
            setChoosing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Payments({
  words: w,
  methodName,
  payments,
  setPayments,
  totalMinor,
  remaining,
  money,
  toText,
  digits,
}: {
  words: Data["words"];
  methodName: (method: TillMethod) => string;
  payments: PaymentRow[];
  setPayments: (rows: PaymentRow[]) => void;
  totalMinor: number;
  remaining: number;
  money: (minor: number) => string;
  toText: (minor: number) => string;
  digits: number;
}) {
  if (totalMinor === 0) return null;
  const start = (method: TillMethod) => setPayments([...payments, { method, amount: toText(Math.max(0, remaining)), tendered: "", reference: "" }]);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{w["ordering.till.pay"]}</h3>
      {payments.map((payment, index) => {
        const update = (change: Partial<PaymentRow>) => setPayments(payments.map((row, at) => (at === index ? { ...row, ...change } : row)));
        const amountMinor = Math.round(Number(payment.amount) * 10 ** digits) || 0;
        return (
          <div key={index} className="flex flex-col gap-2 rounded-lg border border-border p-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="w-24 font-medium">{methodName(payment.method)}</span>
              <Input inputMode="decimal" value={payment.amount} onChange={(event) => update({ amount: event.target.value })} className="flex-1" />
              <button type="button" className="text-xs underline" onClick={() => setPayments(payments.filter((_, at) => at !== index))}>
                ✕
              </button>
            </div>
            {payment.method === "cash" ? (
              <div className="flex flex-wrap items-center gap-1">
                <Input inputMode="decimal" placeholder={w["ordering.till.tendered"]} value={payment.tendered} onChange={(event) => update({ tendered: event.target.value })} className="w-28" />
                {cashSuggestions(amountMinor, digits).map((suggestion) => (
                  <button key={suggestion} type="button" className={buttonClass("secondary", "sm")} onClick={() => update({ tendered: toText(suggestion) })}>
                    {suggestion === amountMinor ? w["ordering.till.exact"] : money(suggestion)}
                  </button>
                ))}
              </div>
            ) : (
              <Input placeholder={w["ordering.till.reference"]} value={payment.reference} onChange={(event) => update({ reference: event.target.value })} maxLength={40} />
            )}
          </div>
        );
      })}
      {remaining > 0 ? (
        <div className="flex flex-wrap gap-2">
          {(["cash", "card", "mobile"] as const).map((method) => (
            <Button key={method} type="button" tone="secondary" onClick={() => start(method)}>
              {methodName(method)}
            </Button>
          ))}
        </div>
      ) : null}
      {remaining !== 0 && payments.length > 0 ? <p className="text-sm font-medium text-danger">{w["ordering.till.pay"]}: {money(remaining)}</p> : null}
    </section>
  );
}

function CollectPanel({ data, money, toText }: PanelProps) {
  const { words: w } = data;
  const fetcher = useFetcher<typeof action>();
  const [chosen, setChosen] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [ref, setRef] = useState(newRef);
  const order = data.collectable.find((entry) => entry.id === chosen) ?? null;
  const result = fetcher.data;
  useEffect(() => {
    if (result?.ok) {
      setChosen(null);
      setPayments([]);
      setRef(newRef());
    }
  }, [result]);
  const methodName = (method: TillMethod) => (method === "mobile" ? w.mobile : w[`ordering.method.${method}`]);
  const paid = payments.reduce((sum, payment) => sum + (Math.round(Number(payment.amount) * 10 ** data.digits) || 0), 0);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      {result?.ok ? (
        <Notice tone="success">
          {result.done} {result.change}{" "}
          {result.receiptHref ? (
            <a href={`${result.receiptHref}?print=1`} target="_blank" rel="noopener" className="underline">
              {w["ordering.till.printReceipt"]}
            </a>
          ) : null}
        </Notice>
      ) : null}
      {result && !result.ok ? <Notice tone="danger">{result.message}</Notice> : null}
      {data.collectable.length === 0 ? <p className="text-muted-foreground">{w["ordering.till.collectNone"]}</p> : null}
      <ul className="flex flex-col gap-2">
        {data.collectable.map((entry) => (
          <li key={entry.id} className={`rounded-card border bg-card p-3 text-sm ${entry.id === chosen ? "border-primary" : "border-border"}`}>
            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="font-semibold">{entry.code}</span> · {entry.customer} · {entry.status}
                <span className="block text-xs text-muted-foreground">{entry.lines}</span>
              </span>
              <span className="flex items-center gap-3">
                <strong>{money(entry.totalMinor)}</strong>
                <Button type="button" size="sm" tone={entry.id === chosen ? "primary" : "secondary"} onClick={() => { setChosen(entry.id); setPayments([]); }}>
                  {w["ordering.till.takePayment"]}
                </Button>
              </span>
            </div>
            {entry.id === chosen && order ? (
              <div className="mt-3 flex flex-col gap-2">
                <Payments words={w} methodName={methodName} payments={payments} setPayments={setPayments} totalMinor={order.totalMinor} remaining={order.totalMinor - paid} money={money} toText={toText} digits={data.digits} />
                <Button
                  type="button"
                  disabled={fetcher.state !== "idle" || paid !== order.totalMinor}
                  onClick={() =>
                    fetcher.submit(
                      {
                        intent: "collect",
                        clientRef: ref,
                        orderId: order.id,
                        payments: payments.map((payment) => ({
                          method: payment.method,
                          amountMinor: Math.round(Number(payment.amount) * 10 ** data.digits) || 0,
                          tenderedMinor: payment.method === "cash" && payment.tendered ? Math.round(Number(payment.tendered) * 10 ** data.digits) : null,
                          reference: payment.reference,
                        })),
                      } as never,
                      { method: "post", encType: "application/json" },
                    )
                  }
                >
                  {fetcher.state !== "idle" ? w["ordering.till.saving"] : w["ordering.till.complete"]}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RefundPanel({ data, money, toText, toMinor }: PanelProps) {
  const { words: w } = data;
  const fetcher = useFetcher<typeof action>();
  const [chosen, setChosen] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<TillMethod>("cash");
  const [restock, setRestock] = useState(true);
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const sale = data.recent.find((entry) => entry.id === chosen) ?? null;
  const result = fetcher.data;
  useEffect(() => {
    if (result?.ok) {
      setChosen(null);
      setPin("");
    }
  }, [result]);
  const choose = (id: string) => {
    setChosen(id);
    setQuantities({});
    setAmount("");
    setReason("");
  };
  // What the chosen lines cost, with any discount shared out, as a starting amount.
  const suggest = (next: Record<string, number>) => {
    if (!sale) return;
    const raw = sale.lines.reduce((sum, line) => sum + line.unitPriceMinor * (next[line.id] ?? 0), 0);
    const share = sale.subtotalMinor > 0 ? sale.totalMinor / sale.subtotalMinor : 1;
    setAmount(raw > 0 ? toText(Math.min(sale.refundableMinor, Math.round(raw * share))) : "");
  };
  const methodName = (name: TillMethod) => (name === "mobile" ? w.mobile : w[`ordering.method.${name}`]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      {result?.ok ? <Notice tone="success">{result.done}</Notice> : null}
      <ul className="flex flex-col gap-2">
        {data.recent.map((entry) => (
          <li key={entry.id} className={`rounded-card border bg-card p-3 text-sm ${entry.id === chosen ? "border-primary" : "border-border"}`}>
            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="font-semibold">{entry.label}</span> · {entry.when} · {money(entry.totalMinor)}
              </span>
              <span className="flex gap-2">
                <a href={entry.receiptHref} target="_blank" rel="noopener" className={buttonClass("ghost", "sm")}>
                  {w["ordering.till.printReceipt"]}
                </a>
                {entry.refundableMinor > 0 ? (
                  <Button type="button" size="sm" tone="secondary" onClick={() => choose(entry.id)}>
                    {w["ordering.till.refund"]}
                  </Button>
                ) : null}
              </span>
            </div>
            {entry.id === chosen && sale ? (
              <div className="mt-3 flex flex-col gap-2">
                {sale.lines
                  .filter((line) => line.left > 0)
                  .map((line) => (
                    <label key={line.id} className="flex items-center justify-between gap-3">
                      <span>{line.name}</span>
                      <input
                        type="number"
                        min={0}
                        max={line.left}
                        value={quantities[line.id] ?? 0}
                        onChange={(event) => {
                          const next = { ...quantities, [line.id]: Math.max(0, Math.min(line.left, Number(event.target.value) || 0)) };
                          setQuantities(next);
                          suggest(next);
                        }}
                        className="w-20 rounded-lg border border-border bg-card px-2 py-1"
                      />
                    </label>
                  ))}
                <div className="flex flex-wrap items-center gap-2">
                  <Input inputMode="decimal" placeholder={w["ordering.detail.refundAmount"]} value={amount} onChange={(event) => setAmount(event.target.value)} className="w-32" />
                  {(["cash", "card", "mobile"] as const).map((name) => (
                    <Button key={name} type="button" size="sm" tone={method === name ? "primary" : "secondary"} onClick={() => setMethod(name)}>
                      {methodName(name)}
                    </Button>
                  ))}
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={restock} onChange={(event) => setRestock(event.target.checked)} className="size-4 accent-[var(--color-primary)]" />
                  {w["ordering.detail.restock"]}
                </label>
                <Input placeholder={w["ordering.detail.refundReason"]} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} />
                {!data.canRefund || (result && !result.ok && result.needsApproval) ? (
                  <Input type="password" inputMode="numeric" autoComplete="off" placeholder={w["ordering.till.approvalPin"]} value={pin} onChange={(event) => setPin(event.target.value)} maxLength={8} />
                ) : null}
                {result && !result.ok ? <Notice tone="danger">{result.message}</Notice> : null}
                <Button
                  type="button"
                  tone="danger"
                  disabled={fetcher.state !== "idle" || toMinor(amount) === null}
                  onClick={() =>
                    fetcher.submit(
                      {
                        intent: "refund",
                        refund: {
                          orderId: sale.id,
                          amountMinor: toMinor(amount) ?? 0,
                          lines: Object.entries(quantities)
                            .filter(([, quantity]) => quantity > 0)
                            .map(([lineId, quantity]) => ({ lineId, quantity })),
                          method,
                          reference: "",
                          restock,
                          reason,
                          approvalPin: pin,
                        },
                      } as never,
                      { method: "post", encType: "application/json" },
                    )
                  }
                >
                  {w["ordering.till.refund"]}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

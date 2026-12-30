// The till, full screen: ring up a sale from the catalog (search, tap or
// scan a barcode), take cash, card or mobile money, split if needed, and
// print the receipt. Also takes payment for online orders paid in store,
// and gives refunds. A sale sent twice (a tap repeated, a retry after the
// connection dropped) is recorded once. What someone's role doesn't let them
// do they ask a manager for, who answers on their own phone: see approvals.ts.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs, type ClientActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { EmptyState, fillWords, StaffScreen, wordsFor } from "../../../admin/index.js";
import { staffScreen } from "../../../admin/server.js";
import { addDays, currencyDigits, dateFormat, localDate, parseAmount, zonedTime } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import {
  Badge,
  Button,
  buttonClass,
  Checkbox,
  Field,
  formatPrice,
  IconButton,
  IconCheck,
  IconClose,
  IconCreditCard,
  IconPhone,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconWallet,
  Input,
  Notice,
  Select,
  STAFF_PAGE,
} from "../../../ui/index.js";
import { listTillItems } from "../../catalog/server.js";
import { matchesSearch, searchTerms } from "../../catalog/ui.js";
import { Stepper } from "../cart-panel.js";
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
  type ApprovalKind,
  type SaleInput,
  type TillMethod,
  type TillPaymentInput,
} from "../server.js";
import { ChoicesDialog, ORDERING_UI_WORDS } from "../ui.js";
import type { action as ask, loader as look } from "./api-ask.js";

export const handle = STAFF_PAGE;

export const meta: MetaFunction = () => [{ name: "robots", content: "noindex, nofollow" }];

const WORDS = [
  "ordering.till.title",
  "ordering.till.search",
  "ordering.till.all",
  "ordering.till.categories",
  "ordering.till.left",
  "ordering.till.less",
  "ordering.till.more",
  "ordering.till.removePayment",
  "ordering.till.remaining",
  "ordering.till.method",
  "ordering.till.noMatch",
  "ordering.till.sale",
  "ordering.till.toSale",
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
  "ordering.till.complete",
  "ordering.till.newSale",
  "ordering.till.printReceipt",
  "ordering.till.collect",
  "ordering.till.collectNone",
  "ordering.till.takePayment",
  "ordering.till.receipts",
  "ordering.till.receiptsNone",
  "ordering.till.refund",
  "ordering.till.ask",
  "ordering.till.allowed",
  "ordering.till.refused",
  "ordering.till.cancel",
  "ordering.till.clear",
  "ordering.till.saving",
  "ordering.till.offline",
  "ordering.till.refundOffline",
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
    ask: { href: site.href("ordering.ask"), waiting: site.t("ordering.till.waiting", { page: site.t("ordering.approvals.title") }) },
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
      when: dateFormat(locale, { timeStyle: "short", timeZone: timezone }).format(new Date(order.paidAt ?? order.createdAt)),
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
  | { readonly ok: false; readonly message: string; readonly isOffline?: boolean };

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
    const result = await recordSale(tueely, config, staff, body.sale as SaleInput);
    if (!result.ok) return { ok: false, message: problemText(site, result.problem) };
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
    const result = await refundInPerson(tueely, staff, {
      orderId: String(refund.orderId ?? ""),
      amountMinor: Number(refund.amountMinor),
      lines: Array.isArray(refund.lines) ? (refund.lines as Array<{ lineId: string; quantity: number }>) : [],
      method: String(refund.method ?? "") as TillMethod,
      reference: String(refund.reference ?? ""),
      restock: refund.restock === true,
      reason: String(refund.reason ?? ""),
      ...(typeof refund.approvalId === "string" ? { approvalId: refund.approvalId } : {}),
    });
    if (!result.ok) return { ok: false, message: problemText(site, result.problem) };
    return { ok: true, done: site.t("ordering.detail.refundDone"), change: null, receiptHref: null };
  }
  return { ok: false, message: site.t("ordering.till.problem.incomplete") };
}

/**
 * Keeps the sale on the screen when the connection drops as it's sent. It
 * can be sent again as it is: the same sale is only ever recorded once.
 */
export async function clientAction({ serverAction }: ClientActionFunctionArgs): Promise<ActionResult> {
  try {
    return await serverAction<typeof action>();
  } catch (error) {
    // The browser's own error for a request that got no answer.
    if (error instanceof TypeError) return { ok: false, message: "", isOffline: true };
    throw error;
  }
}

/** Sends a sale, a payment or a refund, and brings the page up to date once it's recorded. */
function useSend() {
  const fetcher = useFetcher<typeof action>();
  const { revalidate } = useRevalidator();
  const result = fetcher.data;
  useEffect(() => {
    if (result?.ok) void revalidate();
  }, [result, revalidate]);
  return {
    fetcher,
    result,
    // Not brought up to date after a failure: without a connection that would take the page, and the sale, away.
    send: (body: Readonly<Record<string, unknown>>) => void fetcher.submit(body as never, { method: "post", encType: "application/json", defaultShouldRevalidate: false }),
  };
}

/** How often the till looks whether a manager has answered. */
const LOOK_EVERY = 3_000;

/**
 * Asks a manager to allow something this person can't do, and waits for the
 * answer. It counts for this sale or order, up to the amount asked for:
 * anything more is asked again.
 */
function useAsk(href: string, kind: ApprovalKind, ref: string, amountMinor: number) {
  const question = useFetcher<typeof ask>();
  const answer = useFetcher<typeof look>();
  const [asked, setAsked] = useState({ ref: "", amountMinor: 0 });
  const id = question.state === "idle" && asked.ref === ref && asked.amountMinor >= amountMinor ? (question.data?.id ?? null) : null;
  const given = id !== null && answer.data?.id === id ? answer.data : null;
  const isAsking = question.state !== "idle";
  const state = isAsking || (id !== null && (given?.state ?? "waiting") === "waiting") ? "waiting" : given?.state === "allowed" || given?.state === "refused" ? given.state : "none";
  const { load } = answer;
  useEffect(() => {
    if (!id || state !== "waiting") return;
    const timer = window.setInterval(() => void load(`${href}?id=${encodeURIComponent(id)}`), LOOK_EVERY);
    return () => window.clearInterval(timer);
  }, [id, state, href, load]);
  return {
    state,
    by: given?.by ?? "",
    id: state === "allowed" ? id : null,
    ask: (detail: string) => {
      setAsked({ ref, amountMinor });
      void question.submit({ kind, ref, amount: String(amountMinor), detail }, { method: "post", action: href });
    },
  };
}

/** What came of asking, and the button that asks. */
function Ask({ approval, detail, disabled, data }: { readonly approval: ReturnType<typeof useAsk>; readonly detail: string; readonly disabled: boolean; readonly data: Data }) {
  const { words: w } = data;
  return (
    <>
      {approval.state === "waiting" ? <Notice>{data.ask.waiting}</Notice> : null}
      {approval.state === "refused" ? <Notice tone="danger">{fillWords(w["ordering.till.refused"], { name: approval.by })}</Notice> : null}
      <Button type="button" size="lg" className="w-full" disabled={disabled || approval.state === "waiting"} onClick={() => approval.ask(detail)}>
        {w["ordering.till.ask"]}
      </Button>
    </>
  );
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

/** The ways to pay at the till, in the order they're offered. */
const METHODS: Record<TillMethod, typeof IconWallet> = { cash: IconWallet, card: IconCreditCard, mobile: IconPhone };
/** At this many or fewer, the tile says how many are left. */
const LOW = 5;
const QUIET = "tap-box cursor-pointer text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

const newRef = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replaceAll(/[^A-Za-z0-9_-]/g, "");

export default function TillPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w, currency, locale, digits } = data;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  const toText = (minor: number) => (minor / 10 ** digits).toFixed(digits);
  const toMinor = (text: string) => parseAmount(text, digits);
  const [tab, setTab] = useState<"sale" | "collect" | "refund">("sale");
  const revalidator = useRevalidator();
  const names = { sale: w["ordering.till.sale"], collect: w["ordering.till.collect"], refund: w["ordering.till.receipts"] };

  return (
    <StaffScreen
      frame={data.frame}
      title={w["ordering.till.title"]}
      actions={
        <span className="flex gap-1 rounded-control bg-ink-foreground/12 p-1">
          {(["sale", "collect", "refund"] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => {
                setTab(name);
                if (name !== "sale") void revalidator.revalidate();
              }}
              className={`flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-control px-3.5 text-[0.8125rem] font-semibold transition-colors whitespace-nowrap max-lg:flex-auto max-sm:px-2 ${tab === name ? "bg-primary text-primary-foreground" : "hover:bg-ink-foreground/12"}`}
            >
              {names[name]}
              {name === "collect" && data.collectable.length > 0 ? (
                <span className={`type-figures min-w-5 rounded-full px-1.5 text-center text-xs leading-5 ${tab === name ? "bg-ink text-ink-foreground" : "bg-primary text-primary-foreground"}`}>{data.collectable.length}</span>
              ) : null}
            </button>
          ))}
        </span>
      }
    >
      {/* Stays as it is while the other two are open, so a look at the orders doesn't lose the sale. */}
      <div hidden={tab !== "sale"}>
        <SalePanel data={data} money={money} toText={toText} toMinor={toMinor} />
      </div>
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
  const { fetcher, result, send } = useSend();
  const [ref, setRef] = useState(newRef);
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [choosing, setChoosing] = useState<TillItem | null>(null);
  const [custom, setCustom] = useState({ name: "", price: "" });
  const [discount, setDiscount] = useState<{ kind: "amount" | "percent"; value: string; reason: string } | null>(null);
  const [customer, setCustomer] = useState({ name: "", phone: "" });
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const searchBox = useRef<HTMLInputElement>(null);
  const done = result?.ok === true;

  const categories = useMemo(() => [...new Set(data.items.map((item) => item.category).filter(Boolean))], [data.items]);
  const found = useMemo(() => {
    const text = search.trim().toLowerCase();
    // Typing looks through everything, whichever category is open.
    if (!text) return data.items.filter((item) => !category || item.category === category).slice(0, 60);
    const terms = searchTerms(text);
    return data.items.filter((item) => (terms.length > 0 && matchesSearch([item.name], terms)) || item.codes.some((code) => code.toLowerCase() === text)).slice(0, 60);
  }, [search, category, data.items]);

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
  const approval = useAsk(data.ask.href, "discount", ref, discountMinor);
  const mustAsk = discountMinor > 0 && !data.canDiscount;
  const isPaid = totals.totalMinor === 0 || remaining === 0;

  const reset = () => {
    setLines([]);
    setDiscount(null);
    setCustomer({ name: "", phone: "" });
    setPayments([]);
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
      ...(approval.id ? { approvalId: approval.id } : {}),
    };
    send({ intent: "sale", sale });
  };

  if (done) {
    return (
      <div className="mx-auto grid max-w-md justify-items-center gap-6 px-6 py-16 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-success text-success-foreground">
          <IconCheck className="size-8" />
        </span>
        <p className="text-2xl font-bold">{result.done}</p>
        {result.change ? <p className="w-full rounded-[min(var(--radius-card),1rem)] bg-primary px-6 py-6 text-3xl font-bold text-primary-foreground">{result.change}</p> : null}
        <div className="flex flex-wrap justify-center gap-3">
          {result.receiptHref ? (
            <a href={`${result.receiptHref}?print=1`} target="_blank" rel="noopener" className={buttonClass("secondary", "lg")}>
              <IconReceipt className="size-5" />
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
  const chip = (isOn: boolean) =>
    `min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-control border px-4 text-sm font-semibold transition-colors ${isOn ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:border-muted-foreground/60"}`;
  const change = (key: string, quantity: number) => setLines((all) => (quantity > 0 ? all.map((entry) => (entry.key === key ? { ...entry, quantity } : entry)) : all.filter((entry) => entry.key !== key)));
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_26rem] xl:grid-cols-[minmax(0,1fr)_29rem]">
      <section className="grid content-start gap-4 p-4 lg:p-6">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchBox}
            autoFocus
            type="search"
            aria-label={w["ordering.till.search"]}
            placeholder={w["ordering.till.search"]}
            value={search}
            className="h-13! pl-12! text-base!"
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
        </div>
        {categories.length > 1 ? (
          <div role="group" aria-label={w["ordering.till.categories"]} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-6 lg:px-6">
            {["", ...categories].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={!search && category === name}
                onClick={() => {
                  setCategory(name);
                  setSearch("");
                }}
                className={chip(!search && category === name)}
              >
                {name || w["ordering.till.all"]}
              </button>
            ))}
          </div>
        ) : null}
        {found.length === 0 ? <p className="py-8 text-center text-muted-foreground">{w["ordering.till.noMatch"]}</p> : null}
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-5 xl:grid-cols-4">
          {found.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => pick(item)}
                className="flex h-full min-h-26 w-full cursor-pointer flex-col items-start justify-between gap-3 rounded-[min(var(--radius-card),0.875rem)] border border-border bg-card p-3.5 text-left transition-colors hover:border-ink active:bg-primary-soft"
              >
                <span className="text-[0.9375rem] font-semibold leading-snug">{item.name}</span>
                <span className="type-figures flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[0.9375rem]">
                  {money(item.priceMinor)}
                  {item.stock !== null && item.stock <= LOW ? <Badge tone={item.stock <= 0 ? "danger" : "accent"}>{w["ordering.till.left"].replace("{count}", String(item.stock))}</Badge> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3 rounded-[min(var(--radius-card),0.875rem)] border border-dashed border-muted-foreground/40 p-4 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const price = toMinor(custom.price);
            if (!custom.name.trim() || price === null) return;
            add({ itemId: null, name: custom.name.trim(), detail: "", optionIds: [], unitPriceMinor: price, isTaxable: true });
            setCustom({ name: "", price: "" });
          }}
        >
          <h2 className="font-bold sm:col-span-3">{w["ordering.till.custom"]}</h2>
          <Field label={w["ordering.till.customName"]}>{(ids) => <Input {...ids} value={custom.name} onChange={(event) => setCustom({ ...custom, name: event.target.value })} maxLength={120} />}</Field>
          <Field label={w["ordering.till.customPrice"]}>{(ids) => <Input {...ids} inputMode="decimal" value={custom.price} onChange={(event) => setCustom({ ...custom, price: event.target.value })} />}</Field>
          <Button tone="secondary">
            <IconPlus className="size-4.5" />
            {w["ordering.till.add"]}
          </Button>
        </form>
        {/* On a phone the sale is under the items. This keeps its total in sight, and goes there. */}
        {lines.length > 0 ? (
          <a href="#sale" className="type-figures sticky bottom-0 z-10 -mx-4 -mb-4 flex min-h-14 items-center justify-between gap-4 bg-ink px-5 pb-[env(safe-area-inset-bottom)] font-bold text-ink-foreground lg:hidden">
            {fillWords(w["ordering.till.toSale"], { count: lines.reduce((sum, line) => sum + line.quantity, 0) })}
            <span className="text-lg">{money(totals.totalMinor)}</span>
          </a>
        ) : null}
      </section>

      {/* The sale stays in view while the items scroll, with the total and the way to finish always at its foot. */}
      <aside id="sale" className="flex flex-col border-border bg-card max-lg:scroll-mt-24 max-lg:border-t lg:sticky lg:top-(--bar) lg:h-[calc(100dvh-var(--bar))] lg:border-l">
        <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-5">
          <h2 className="text-xl font-bold">{w["ordering.till.sale"]}</h2>
          {lines.length > 0 ? (
            <button type="button" onClick={reset} className="tap-box cursor-pointer text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {w["ordering.till.clear"]}
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {lines.length === 0 ? <p className="py-10 text-center text-[0.9375rem] text-muted-foreground">{w["ordering.till.empty"]}</p> : null}
          <ul>
            {lines.map((line) => (
              <li key={line.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b border-border py-2.5">
                <span className="text-[0.9375rem] font-semibold leading-snug">
                  {line.name}
                  {line.detail ? <span className="block text-sm font-normal text-muted-foreground">{line.detail}</span> : null}
                </span>
                <Stepper quantity={line.quantity} less={`${w["ordering.till.less"]}, ${line.name}`} more={`${w["ordering.till.more"]}, ${line.name}`} onChange={(quantity) => change(line.key, quantity)} />
                <span className="type-figures min-w-14 text-right text-[0.9375rem] font-semibold">{money(line.unitPriceMinor * line.quantity)}</span>
              </li>
            ))}
          </ul>

          {lines.length > 0 ? (
            <div className="grid gap-4 pt-4">
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                {discount ? (
                  <div className="grid w-full gap-3 rounded-[0.75rem] bg-muted p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-bold">{w["ordering.till.discount"]}</h3>
                      <button type="button" className={QUIET} onClick={() => setDiscount(null)}>
                        {w["ordering.till.removeDiscount"]}
                      </button>
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                      <Select aria-label={w["ordering.till.discount"]} value={discount.kind} onChange={(event) => setDiscount({ ...discount, kind: event.target.value as "amount" | "percent" })}>
                        <option value="amount">{w["ordering.till.discountAmount"]}</option>
                        <option value="percent">{w["ordering.till.discountPercent"]}</option>
                      </Select>
                      <Input autoFocus aria-label={discount.kind === "amount" ? w["ordering.till.discountAmount"] : w["ordering.till.discountPercent"]} inputMode="decimal" value={discount.value} onChange={(event) => setDiscount({ ...discount, value: event.target.value })} />
                    </div>
                    <Input aria-label={w["ordering.till.discountReason"]} placeholder={w["ordering.till.discountReason"]} value={discount.reason} onChange={(event) => setDiscount({ ...discount, reason: event.target.value })} maxLength={120} />
                  </div>
                ) : (
                  <button type="button" className={QUIET} onClick={() => setDiscount({ kind: "amount", value: "", reason: "" })}>
                    {w["ordering.till.discount"]}
                  </button>
                )}
                <details className="open:w-full">
                  <summary className={`${QUIET} w-fit list-none [&::-webkit-details-marker]:hidden`}>{w["ordering.till.customer"]}</summary>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Input aria-label={w["ordering.checkout.name"]} placeholder={w["ordering.checkout.name"]} value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} maxLength={80} />
                    <Input aria-label={w["ordering.checkout.phone"]} placeholder={w["ordering.checkout.phone"]} type="tel" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} maxLength={40} />
                  </div>
                </details>
              </div>

              <dl className="type-figures grid gap-1.5 text-[0.9375rem] text-muted-foreground">
                <div className="flex justify-between gap-6">
                  <dt>{w["ordering.totals.subtotal"]}</dt>
                  <dd>{money(totals.subtotalMinor)}</dd>
                </div>
                {totals.discountMinor > 0 ? (
                  <div className="flex justify-between gap-6">
                    <dt>{w["ordering.totals.discount"]}</dt>
                    <dd>−{money(totals.discountMinor)}</dd>
                  </div>
                ) : null}
                {totals.taxMinor > 0 ? (
                  <div className="flex justify-between gap-6">
                    <dt>{data.taxLine}</dt>
                    <dd>{money(totals.taxMinor)}</dd>
                  </div>
                ) : null}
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
            </div>
          ) : null}
        </div>

        {lines.length > 0 ? (
          <div className="grid gap-3.5 border-t border-border bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 max-lg:sticky max-lg:bottom-0">
            {result && !result.ok ? <Notice tone="danger">{result.isOffline ? w["ordering.till.offline"] : result.message}</Notice> : null}
            {mustAsk && approval.state === "allowed" ? <Notice tone="success">{fillWords(w["ordering.till.allowed"], { name: approval.by })}</Notice> : null}
            <p className="type-figures flex items-baseline justify-between gap-6 text-2xl font-bold">
              <span className="text-lg">{w["ordering.till.total"]}</span>
              {money(totals.totalMinor)}
            </p>
            {mustAsk && approval.state !== "allowed" ? (
              <Ask approval={approval} data={data} disabled={false} detail={[lines.map((line) => `${line.quantity} × ${line.name}`).join(", "), money(totals.subtotalMinor), discount?.reason.trim()].filter(Boolean).join(". ")} />
            ) : (
              <Button type="button" size="lg" className="w-full" disabled={fetcher.state !== "idle" || !isPaid} onClick={submit}>
                {fetcher.state !== "idle" ? w["ordering.till.saving"] : w["ordering.till.complete"]}
              </Button>
            )}
          </div>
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
    <section className="grid gap-3">
      <h3 className="font-bold">{w["ordering.till.pay"]}</h3>
      {payments.map((payment, index) => {
        const update = (change: Partial<PaymentRow>) => setPayments(payments.map((row, at) => (at === index ? { ...row, ...change } : row)));
        const amountMinor = Math.round(Number(payment.amount) * 10 ** digits) || 0;
        const Icon = METHODS[payment.method];
        return (
          <div key={index} className="grid gap-2.5 rounded-[0.75rem] border border-border p-3">
            <div className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-center gap-2">
              <span className="flex items-center gap-2 text-[0.9375rem] font-semibold">
                <Icon className="size-5 text-muted-foreground" />
                {methodName(payment.method)}
              </span>
              <Input aria-label={methodName(payment.method)} inputMode="decimal" value={payment.amount} onChange={(event) => update({ amount: event.target.value })} className="type-figures text-right" />
              <IconButton aria-label={`${w["ordering.till.removePayment"]}, ${methodName(payment.method)}`} onClick={() => setPayments(payments.filter((_, at) => at !== index))} className="min-h-10!">
                <IconClose className="size-4.5" />
              </IconButton>
            </div>
            {payment.method === "cash" ? (
              <div className="flex flex-wrap items-center gap-2">
                {cashSuggestions(amountMinor, digits).map((suggestion) => {
                  const text = toText(suggestion);
                  return (
                    <button key={suggestion} type="button" aria-pressed={payment.tendered === text} className={`${buttonClass(payment.tendered === text ? "ink" : "secondary", "sm")} type-figures min-h-10!`} onClick={() => update({ tendered: text })}>
                      {suggestion === amountMinor ? w["ordering.till.exact"] : money(suggestion)}
                    </button>
                  );
                })}
                <Input aria-label={w["ordering.till.tendered"]} inputMode="decimal" placeholder={w["ordering.till.tendered"]} value={payment.tendered} onChange={(event) => update({ tendered: event.target.value })} className="h-10! w-36! flex-1" />
              </div>
            ) : (
              <Input aria-label={w["ordering.till.reference"]} placeholder={w["ordering.till.reference"]} value={payment.reference} onChange={(event) => update({ reference: event.target.value })} maxLength={40} />
            )}
          </div>
        );
      })}
      {payments.length > 0 && remaining !== 0 ? <p className="text-[0.9375rem] font-semibold text-danger">{w["ordering.till.remaining"].replace("{amount}", money(remaining))}</p> : null}
      {remaining > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(METHODS) as TillMethod[]).map((method) => {
            const Icon = METHODS[method];
            return (
              <button
                key={method}
                type="button"
                onClick={() => start(method)}
                className="grid min-h-18 cursor-pointer justify-items-center gap-1.5 rounded-[0.75rem] border border-border bg-card px-2 py-3 text-sm font-semibold transition-colors hover:border-ink active:bg-primary-soft"
              >
                <Icon className="size-5.5" />
                {methodName(method)}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

/** An order or a sale in a list, which opens to what can be done with it. */
function Row({ code, title, about, total, action, open, children }: { readonly code: string; readonly title: string; readonly about: ReactNode; readonly total: string; readonly action: ReactNode; readonly open: boolean; readonly children?: ReactNode }) {
  return (
    <li className={`border-b border-border last:border-0 ${open ? "bg-muted/50" : ""}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 px-5 py-4 sm:grid-cols-[6rem_minmax(0,1fr)_auto_auto] sm:px-6">
        <span className="type-number text-xl leading-none max-sm:col-start-1">{code}</span>
        <span className="min-w-0 max-sm:col-span-2 max-sm:row-start-2">
          <span className="font-semibold">{title}</span>
          <span className="block text-sm text-muted-foreground">{about}</span>
        </span>
        <span className="type-figures text-right text-lg font-bold max-sm:col-start-2 max-sm:row-start-1">{total}</span>
        <span className="flex justify-end gap-2 max-sm:col-span-2">{action}</span>
      </div>
      {open ? <div className="grid gap-4 px-5 pb-6 sm:px-6">{children}</div> : null}
    </li>
  );
}

function List({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[min(var(--radius-card),1rem)] border border-border bg-card">
      <h2 className="border-b border-border px-5 py-4 text-lg font-bold sm:px-6">{title}</h2>
      {children}
    </section>
  );
}

function CollectPanel({ data, money, toText }: PanelProps) {
  const { words: w } = data;
  const { fetcher, result, send } = useSend();
  const [chosen, setChosen] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [ref, setRef] = useState(newRef);
  const order = data.collectable.find((entry) => entry.id === chosen) ?? null;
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
    <div className="mx-auto grid max-w-4xl gap-5 p-4 lg:py-8">
      {result?.ok ? (
        <Notice tone="success">
          {result.done} {result.change}{" "}
          {result.receiptHref ? (
            <a href={`${result.receiptHref}?print=1`} target="_blank" rel="noopener" className="tap-box font-semibold underline underline-offset-4">
              {w["ordering.till.printReceipt"]}
            </a>
          ) : null}
        </Notice>
      ) : null}
      {result && !result.ok ? <Notice tone="danger">{result.isOffline ? w["ordering.till.offline"] : result.message}</Notice> : null}
      <List title={w["ordering.till.collect"]}>
        {data.collectable.length === 0 ? <EmptyState>{w["ordering.till.collectNone"]}</EmptyState> : null}
        <ul>
          {data.collectable.map((entry) => (
            <Row
              key={entry.id}
              code={entry.code}
              title={entry.customer}
              about={entry.lines}
              total={money(entry.totalMinor)}
              open={entry.id === chosen && order !== null}
              action={
                <>
                  <Badge className="self-center">{entry.status}</Badge>
                  <Button
                    type="button"
                    size="sm"
                    tone={entry.id === chosen ? "secondary" : "primary"}
                    onClick={() => {
                      setChosen(entry.id === chosen ? null : entry.id);
                      setPayments([]);
                    }}
                  >
                    {entry.id === chosen ? w["ordering.till.cancel"] : w["ordering.till.takePayment"]}
                  </Button>
                </>
              }
            >
              {order ? (
                <>
                  <Payments words={w} methodName={methodName} payments={payments} setPayments={setPayments} totalMinor={order.totalMinor} remaining={order.totalMinor - paid} money={money} toText={toText} digits={data.digits} />
                  <Button
                    type="button"
                    size="lg"
                    disabled={fetcher.state !== "idle" || paid !== order.totalMinor}
                    onClick={() =>
                      send({
                        intent: "collect",
                        clientRef: ref,
                        orderId: order.id,
                        payments: payments.map((payment) => ({
                          method: payment.method,
                          amountMinor: Math.round(Number(payment.amount) * 10 ** data.digits) || 0,
                          tenderedMinor: payment.method === "cash" && payment.tendered ? Math.round(Number(payment.tendered) * 10 ** data.digits) : null,
                          reference: payment.reference,
                        })),
                      })
                    }
                  >
                    {fetcher.state !== "idle" ? w["ordering.till.saving"] : w["ordering.till.complete"]}
                  </Button>
                </>
              ) : null}
            </Row>
          ))}
        </ul>
      </List>
    </div>
  );
}

function RefundPanel({ data, money, toText, toMinor }: PanelProps) {
  const { words: w } = data;
  const { fetcher, result, send } = useSend();
  const [chosen, setChosen] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<TillMethod>("cash");
  const [restock, setRestock] = useState(true);
  const [reason, setReason] = useState("");
  const sale = data.recent.find((entry) => entry.id === chosen) ?? null;
  const approval = useAsk(data.ask.href, "refund", sale?.id ?? "", toMinor(amount) ?? 0);
  useEffect(() => {
    if (result?.ok) setChosen(null);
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
    <div className="mx-auto grid max-w-4xl gap-5 p-4 lg:py-8">
      {result?.ok ? <Notice tone="success">{result.done}</Notice> : null}
      <List title={w["ordering.till.receipts"]}>
        {data.recent.length === 0 ? <EmptyState>{w["ordering.till.receiptsNone"]}</EmptyState> : null}
        <ul>
          {data.recent.map((entry) => (
            <Row
              key={entry.id}
              code={entry.label}
              title={entry.when}
              about={entry.lines.map((line) => line.name).join(", ")}
              total={money(entry.totalMinor)}
              open={entry.id === chosen && sale !== null}
              action={
                <>
                  <a href={entry.receiptHref} target="_blank" rel="noopener" aria-label={`${w["ordering.till.printReceipt"]}, ${entry.label}`} className={buttonClass("ghost", "sm")}>
                    <IconReceipt className="size-4.5" />
                  </a>
                  {entry.refundableMinor > 0 ? (
                    <Button type="button" size="sm" tone="secondary" onClick={() => (entry.id === chosen ? setChosen(null) : choose(entry.id))}>
                      {entry.id === chosen ? w["ordering.till.cancel"] : w["ordering.till.refund"]}
                    </Button>
                  ) : null}
                </>
              }
            >
              {sale ? (
                <>
                  <ul className="grid gap-2">
                    {sale.lines
                      .filter((line) => line.left > 0)
                      .map((line) => (
                        <li key={line.id}>
                          <label className="flex items-center justify-between gap-4 text-[0.9375rem]">
                            <span className="font-medium">{line.name}</span>
                            <Input
                              type="number"
                              min={0}
                              max={line.left}
                              value={quantities[line.id] ?? 0}
                              className="type-figures h-10! w-22! shrink-0"
                              onChange={(event) => {
                                const next = { ...quantities, [line.id]: Math.max(0, Math.min(line.left, Number(event.target.value) || 0)) };
                                setQuantities(next);
                                suggest(next);
                              }}
                            />
                          </label>
                        </li>
                      ))}
                  </ul>
                  <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <Field label={w["ordering.detail.refundAmount"]}>{(ids) => <Input {...ids} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
                    <div role="group" aria-label={w["ordering.till.method"]} className="grid grid-cols-3 gap-2 self-end">
                      {(Object.keys(METHODS) as TillMethod[]).map((name) => (
                        <button key={name} type="button" aria-pressed={method === name} className={`${buttonClass(method === name ? "ink" : "secondary")} px-2!`} onClick={() => setMethod(name)}>
                          {methodName(name)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Field label={w["ordering.detail.refundReason"]}>{(ids) => <Input {...ids} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200} />}</Field>
                  <Checkbox label={w["ordering.detail.restock"]} checked={restock} onChange={(event) => setRestock(event.target.checked)} />
                  {result && !result.ok ? <Notice tone="danger">{result.isOffline ? w["ordering.till.refundOffline"] : result.message}</Notice> : null}
                  {!data.canRefund && approval.state === "allowed" ? <Notice tone="success">{fillWords(w["ordering.till.allowed"], { name: approval.by })}</Notice> : null}
                  {!data.canRefund && approval.state !== "allowed" ? (
                    <Ask approval={approval} data={data} disabled={!toMinor(amount)} detail={[sale.label, sale.lines.filter((line) => quantities[line.id]).map((line) => `${quantities[line.id]} × ${line.name}`).join(", "), reason.trim()].filter(Boolean).join(". ")} />
                  ) : (
                    <Button
                      type="button"
                      tone="danger"
                      size="lg"
                      disabled={fetcher.state !== "idle" || toMinor(amount) === null}
                      onClick={() =>
                        send({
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
                            ...(approval.id ? { approvalId: approval.id } : {}),
                          },
                        })
                      }
                    >
                      {w["ordering.till.refund"]}
                    </Button>
                  )}
                </>
              ) : null}
            </Row>
          ))}
        </ul>
      </List>
    </div>
  );
}

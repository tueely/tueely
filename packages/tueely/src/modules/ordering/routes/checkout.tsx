// Checkout: the cart, pickup or delivery, when, the customer's details, a
// tip and how to pay. Card orders go on to Stripe's page; the rest go
// straight to the order's own page.
import { useEffect, useMemo, useRef, useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { clientIp, getPageMeta, getTueely, overLimit } from "../../../server/index.js";
import { Button, buttonClass, Field, formatPrice, Input, Notice, TextArea } from "../../../ui/index.js";
import { cartForServer, useCart } from "../cart.js";
import {
  createCheckoutSession,
  expireOrder,
  getOrderByToken,
  guestHashOf,
  markPaid,
  newGuest,
  orderingConfig,
  placeOrder,
  problemText,
  readCartInput,
  releaseCheckout,
  setStripeSession,
  settleStalePaymentsLater,
  stripeKeys,
  type OrderWithLines,
  type StripeLine,
} from "../server.js";
import type { CartPricing } from "./api-cart.js";

const WORDS = [
  "ordering.checkout.title",
  "ordering.cart.title",
  "ordering.cart.empty",
  "ordering.cart.browse",
  "ordering.cart.remove",
  "ordering.cart.less",
  "ordering.cart.more",
  "ordering.cart.checking",
  "ordering.checkout.how",
  "ordering.fulfillment.pickup",
  "ordering.fulfillment.delivery",
  "ordering.checkout.address",
  "ordering.checkout.addressHint",
  "ordering.checkout.addressDetails",
  "ordering.checkout.checkAddress",
  "ordering.delivery.ok",
  "ordering.checkout.when",
  "ordering.checkout.asap",
  "ordering.checkout.later",
  "ordering.checkout.day",
  "ordering.checkout.time",
  "ordering.checkout.noSlots",
  "ordering.checkout.contact",
  "ordering.checkout.name",
  "ordering.checkout.phone",
  "ordering.checkout.phoneHint",
  "ordering.checkout.email",
  "ordering.checkout.emailHint",
  "ordering.checkout.notes",
  "ordering.checkout.tip",
  "ordering.checkout.noTip",
  "ordering.checkout.pay",
  "ordering.payment.card",
  "ordering.payment.in_store",
  "ordering.payment.atDoor",
  "ordering.checkout.place",
  "ordering.checkout.placeAndPay",
  "ordering.checkout.placing",
  "ordering.checkout.cancelled",
  "ordering.totals.subtotal",
  "ordering.totals.delivery",
  "ordering.totals.tip",
  "ordering.totals.total",
  "ordering.paused",
  "core.admin.optional",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const config = await orderingConfig(tueely);
  const url = new URL(request.url);

  // Back from Stripe without paying: let that order go now, and its stock with it.
  // Others left unpaid are closed too, after this page is sent.
  settleStalePaymentsLater(tueely);
  let cancelled = false;
  const token = url.searchParams.get("cancelled");
  if (token) {
    const order = await getOrderByToken(db, token);
    if (order?.status === "pending_payment") cancelled = await releaseCheckout(tueely, order, "customer");
  }

  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.checkout.title") }),
    words: wordsFor(site.t, WORDS),
    taxLine: config.pricing.taxIncluded ? site.t("ordering.totals.taxIncluded", { label: config.taxLabel }) : site.t("ordering.totals.tax", { label: config.taxLabel }),
    accepting: config.accepting,
    pauseMessage: config.pauseMessage || site.t("ordering.paused"),
    pickup: config.pickup,
    delivery: config.delivery,
    payOnline: config.payOnline,
    payInStore: config.payInStore,
    tipPercents: config.tipPercents,
    checkoutNote: config.checkoutNote,
    cancelled,
    currency: site.site.currency,
    locale: site.site.locale,
    cartApi: site.href("ordering.cart"),
    catalogHref: site.hasRoute("catalog.index") ? site.href("catalog.index") : "/",
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const text = (name: string, max = 500) => String(form.get(name) ?? "").slice(0, max);
  if (await overLimit(db, { bucket: "ordering.place", key: clientIp(request), limit: 20, windowMinutes: 60 })) {
    return { problem: site.t("ordering.problem.tryAgain"), field: null };
  }
  let lines: ReturnType<typeof readCartInput> = [];
  try {
    lines = readCartInput(JSON.parse(text("cart", 50_000) || "[]"));
  } catch {
    lines = [];
  }
  const config = await orderingConfig(tueely);
  const keys = stripeKeys(tueely.env);
  const origin = new URL(request.url).origin;
  const headers = new Headers();
  let guest = await guestHashOf(request);
  if (!guest) {
    const fresh = await newGuest(request);
    guest = fresh.hash;
    headers.append("Set-Cookie", fresh.cookie);
  }
  const expected = Number(text("expectedTotal", 20));
  const result = await placeOrder(
    tueely,
    config,
    {
      fulfillment: text("fulfillment", 10) === "delivery" ? "delivery" : "pickup",
      when: text("when", 40) || "asap",
      address: text("address", 200),
      addressDetails: text("addressDetails", 200),
      name: text("name", 80),
      phone: text("phone", 40),
      email: text("email", 120),
      notes: text("notes", 500),
      tipMinor: Number(text("tipMinor", 20)) || 0,
      payment: text("payment", 10) === "card" ? "card" : "in_store",
      lines,
      expectedTotalMinor: Number.isInteger(expected) && text("expectedTotal", 20) !== "" ? expected : null,
    },
    { origin, guestHash: guest, isStripeTest: keys.isTest },
  );
  if (!result.ok) return { problem: problemText(site, result.problem), field: result.field ?? null };

  const { order } = result;
  const orderPage = site.href("ordering.order", { token: order.token });
  if (order.paymentMethod !== "card") return redirect(`${orderPage}?placed=1`, { headers });
  if (order.totalMinor === 0) {
    await markPaid(db, order.id, { paymentIntent: null, sessionId: "", amountMinor: 0 });
    return redirect(`${orderPage}?placed=1`, { headers });
  }
  try {
    const session = await createCheckoutSession(keys, {
      orderId: order.id,
      orderCode: order.code,
      token: order.token,
      email: order.customerEmail,
      currency: site.site.currency,
      lines: stripeLines(order, site.t, config.taxLabel),
      successUrl: `${origin}${orderPage}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}${site.href("ordering.checkout")}?cancelled=${encodeURIComponent(order.token)}`,
      businessName: site.site.name,
    });
    if (!session.url) throw new Error("Stripe gave no checkout address.");
    await setStripeSession(db, order.id, session.id);
    return redirect(session.url, { headers });
  } catch (error) {
    console.error("Starting the Stripe checkout failed", error);
    await expireOrder(db, order.id, "customer");
    return { problem: site.t("ordering.problem.stripe"), field: "payment" };
  }
}

/** The order as Stripe's lines: what was ordered, then delivery, tax added on top, and the tip. They add up to the total. */
function stripeLines(order: OrderWithLines, t: (key: string, values?: Record<string, string | number>) => string, taxLabel: string): StripeLine[] {
  const lines: StripeLine[] = order.lines
    .filter((line) => line.unitPriceMinor > 0)
    .map((line) => ({ name: line.name, description: line.options.map((option) => option.name).join(", ") || undefined, unitMinor: line.unitPriceMinor, quantity: line.quantity }));
  if (order.deliveryMinor > 0) lines.push({ name: t("ordering.totals.delivery"), unitMinor: order.deliveryMinor, quantity: 1 });
  if (!order.taxIncluded && order.taxMinor > 0) lines.push({ name: t("ordering.totals.tax", { label: taxLabel }), unitMinor: order.taxMinor, quantity: 1 });
  if (order.tipMinor > 0) lines.push({ name: t("ordering.totals.tip"), unitMinor: order.tipMinor, quantity: 1 });
  return lines;
}

type Tip = { kind: "none" } | { kind: "percent"; percent: number };

export default function CheckoutPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const cart = useCart();
  const { words: w, currency, locale } = data;
  const money = (minor: number) => formatPrice(minor, currency, locale);

  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">(data.pickup || !data.delivery ? "pickup" : "delivery");
  const [address, setAddress] = useState("");
  const [checkedAddress, setCheckedAddress] = useState("");
  const [when, setWhen] = useState("asap");
  const [day, setDay] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip>({ kind: "none" });
  const [payment, setPayment] = useState<"card" | "in_store">(data.payOnline ? "card" : "in_store");
  const [pricing, setPricing] = useState<CartPricing | null>(null);
  const [checking, setChecking] = useState(false);
  const problemRef = useRef<HTMLDivElement>(null);

  const subtotal = pricing?.totals.subtotalMinor ?? cart.subtotalMinor;
  const tipMinor = tip.kind === "percent" ? Math.round((subtotal * tip.percent) / 100) : 0;
  const cartKey = useMemo(() => JSON.stringify(cartForServer(cart.items)), [cart.items]);

  useEffect(() => {
    if (!cart.ready || cart.items.length === 0) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setChecking(true);
      fetch(data.cartApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: JSON.parse(cartKey) as unknown, fulfillment, address: fulfillment === "delivery" ? checkedAddress : "", tipMinor }),
        signal: controller.signal,
      })
        .then(async (response) => (response.ok ? ((await response.json()) as CartPricing) : null))
        .then((next) => {
          if (next) setPricing(next);
        })
        .catch(() => {
          // A newer request replaced this one, or the network is down: the place button checks again anyway.
        })
        .finally(() => {
          if (!controller.signal.aborted) setChecking(false);
        });
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cart.ready, cartKey, fulfillment, checkedAddress, tipMinor, data.cartApi]);

  // Keep the chosen time one that's still offered.
  const days = pricing?.days ?? [];
  const chosenDay = days.find((entry) => entry.date === day) ?? days[0] ?? null;
  useEffect(() => {
    if (!pricing) return;
    if (when === "asap" && !pricing.asap.ok) {
      const first = pricing.days[0]?.times[0];
      setWhen(first ? first.value : "asap");
      setDay(pricing.days[0]?.date ?? null);
    } else if (when !== "asap" && !pricing.days.some((entry) => entry.times.some((time) => time.value === when))) {
      setWhen(pricing.asap.ok ? "asap" : (pricing.days[0]?.times[0]?.value ?? "asap"));
    }
  }, [pricing, when]);

  useEffect(() => {
    if (result?.problem) problemRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [result]);

  if (!cart.ready) return <main className="mx-auto max-w-3xl px-6 py-12" aria-busy="true" />;

  if (cart.items.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{w["ordering.cart.title"]}</h1>
        {data.cancelled ? <Notice className="mt-6">{w["ordering.checkout.cancelled"]}</Notice> : null}
        <p className="mt-6 text-muted-foreground">{w["ordering.cart.empty"]}</p>
        <Link to={data.catalogHref} className={`${buttonClass("primary", "md")} mt-6`}>
          {w["ordering.cart.browse"]}
        </Link>
      </main>
    );
  }

  const placing = navigation.state === "submitting";
  const deliveryOk = fulfillment === "pickup" || pricing?.delivery?.ok === true;
  const blocked = !data.accepting || !pricing?.ok || !deliveryOk || Boolean(pricing?.minimum) || Boolean(pricing?.deliveryMinimum) || (when === "asap" && !pricing?.asap.ok);
  const radio = "size-4 accent-[var(--color-primary)]";
  const choice = "flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm has-[:checked]:border-primary";

  return (
    <main className="mx-auto grid max-w-5xl gap-10 px-6 py-12 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-8">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{w["ordering.checkout.title"]}</h1>
        {data.cancelled ? <Notice>{w["ordering.checkout.cancelled"]}</Notice> : null}
        {!data.accepting ? <Notice tone="danger">{data.pauseMessage}</Notice> : null}
        {data.checkoutNote ? <Notice>{data.checkoutNote}</Notice> : null}

        <Form method="post" className="flex flex-col gap-8" id="checkout">
          <input type="hidden" name="cart" value={cartKey} />
          <input type="hidden" name="expectedTotal" value={pricing?.totals.totalMinor ?? ""} />
          <input type="hidden" name="fulfillment" value={fulfillment} />
          <input type="hidden" name="when" value={when} />
          <input type="hidden" name="address" value={fulfillment === "delivery" ? checkedAddress : ""} />
          <input type="hidden" name="tipMinor" value={tipMinor} />
          <input type="hidden" name="payment" value={payment} />

          {data.pickup && data.delivery ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-lg font-semibold">{w["ordering.checkout.how"]}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["pickup", "delivery"] as const).map((value) => (
                  <label key={value} className={choice}>
                    <input type="radio" className={radio} checked={fulfillment === value} onChange={() => setFulfillment(value)} />
                    {w[`ordering.fulfillment.${value}`]}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {fulfillment === "delivery" ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">{w["ordering.checkout.address"]}</h2>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label={w["ordering.checkout.addressHint"]} className="flex-1" error={pricing?.delivery && !pricing.delivery.ok ? pricing.delivery.message : undefined}>
                  {(ids) => (
                    <Input
                      {...ids}
                      autoComplete="street-address"
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                      onBlur={() => setCheckedAddress(address.trim())}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          setCheckedAddress(address.trim());
                        }
                      }}
                    />
                  )}
                </Field>
                <Button type="button" tone="secondary" onClick={() => setCheckedAddress(address.trim())}>
                  {w["ordering.checkout.checkAddress"]}
                </Button>
              </div>
              {pricing?.delivery?.ok ? <p className="text-sm text-success">{w["ordering.delivery.ok"].replace("{km}", pricing.delivery.km.toFixed(1))}</p> : null}
              <Field label={w["ordering.checkout.addressDetails"]}>{(ids) => <Input {...ids} name="addressDetails" maxLength={200} />}</Field>
            </section>
          ) : null}

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-lg font-semibold">{w["ordering.checkout.when"]}</legend>
            <label className={`${choice} ${pricing && !pricing.asap.ok ? "opacity-60" : ""}`}>
              <input type="radio" className={radio} checked={when === "asap"} disabled={pricing ? !pricing.asap.ok : false} onChange={() => setWhen("asap")} />
              <span className="flex flex-col">
                <span className="font-medium">{w["ordering.checkout.asap"]}</span>
                {pricing ? <span className="text-xs text-muted-foreground">{pricing.asap.text}</span> : null}
              </span>
            </label>
            <label className={choice}>
              <input
                type="radio"
                className={radio}
                checked={when !== "asap"}
                disabled={days.length === 0}
                onChange={() => setWhen(chosenDay?.times[0]?.value ?? "asap")}
              />
              <span className="font-medium">{w["ordering.checkout.later"]}</span>
            </label>
            {when !== "asap" && chosenDay ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={w["ordering.checkout.day"]}>
                  {(ids) => (
                    <select
                      {...ids}
                      className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                      value={chosenDay.date}
                      onChange={(event) => {
                        const next = days.find((entry) => entry.date === event.target.value);
                        setDay(event.target.value);
                        setWhen(next?.times[0]?.value ?? "asap");
                      }}
                    >
                      {days.map((entry) => (
                        <option key={entry.date} value={entry.date}>
                          {entry.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={w["ordering.checkout.time"]}>
                  {(ids) => (
                    <select {...ids} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm" value={when} onChange={(event) => setWhen(event.target.value)}>
                      {chosenDay.times.map((time) => (
                        <option key={time.value} value={time.value}>
                          {time.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
            ) : null}
            {pricing && days.length === 0 && !pricing.asap.ok ? <p className="text-sm text-muted-foreground">{w["ordering.checkout.noSlots"]}</p> : null}
          </fieldset>

          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">{w["ordering.checkout.contact"]}</h2>
            <Field label={w["ordering.checkout.name"]} error={result?.field === "name" ? result.problem : undefined}>
              {(ids) => <Input {...ids} name="name" autoComplete="name" required maxLength={80} />}
            </Field>
            <Field label={w["ordering.checkout.phone"]} hint={w["ordering.checkout.phoneHint"]} error={result?.field === "phone" ? result.problem : undefined}>
              {(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" required maxLength={40} />}
            </Field>
            <Field
              label={payment === "card" ? w["ordering.checkout.email"] : `${w["ordering.checkout.email"]} (${w["core.admin.optional"]})`}
              hint={w["ordering.checkout.emailHint"]}
              error={result?.field === "email" ? result.problem : undefined}
            >
              {(ids) => <Input {...ids} name="email" type="email" autoComplete="email" required={payment === "card"} maxLength={120} />}
            </Field>
            <Field label={w["ordering.checkout.notes"]}>{(ids) => <TextArea {...ids} name="notes" rows={2} maxLength={500} />}</Field>
          </section>

          {data.tipPercents.length > 0 ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-lg font-semibold">{w["ordering.checkout.tip"]}</legend>
              <div className="flex flex-wrap gap-2">
                <label className={choice}>
                  <input type="radio" className={radio} checked={tip.kind === "none"} onChange={() => setTip({ kind: "none" })} />
                  {w["ordering.checkout.noTip"]}
                </label>
                {data.tipPercents.map((percent) => (
                  <label key={percent} className={choice}>
                    <input type="radio" className={radio} checked={tip.kind === "percent" && tip.percent === percent} onChange={() => setTip({ kind: "percent", percent })} />
                    {percent}% · {money(Math.round((subtotal * percent) / 100))}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {data.payOnline && data.payInStore ? (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-lg font-semibold">{w["ordering.checkout.pay"]}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["card", "in_store"] as const).map((value) => (
                  <label key={value} className={choice}>
                    <input type="radio" className={radio} checked={payment === value} onChange={() => setPayment(value)} />
                    {value === "in_store" && fulfillment === "delivery" ? w["ordering.payment.atDoor"] : w[`ordering.payment.${value}`]}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
        </Form>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold">{w["ordering.cart.title"]}</h2>
          <ul className="mt-4 flex flex-col divide-y divide-border">
            {cart.items.map((item) => (
              <li key={item.key} className={`flex flex-col gap-2 py-3 ${pricing?.problemItem === item.itemId ? "text-danger" : ""}`}>
                <div className="flex items-start justify-between gap-3 text-sm">
                  <span>
                    <span className="font-medium">{item.name}</span>
                    {item.optionText ? <span className="block text-xs text-muted-foreground">{item.optionText}</span> : null}
                    {item.notes ? <span className="block text-xs italic text-muted-foreground">{item.notes}</span> : null}
                  </span>
                  <span className="shrink-0">{money(item.unitPriceMinor * item.quantity)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className={buttonClass("secondary", "sm")} aria-label={w["ordering.cart.less"]} onClick={() => cart.setQuantity(item.key, item.quantity - 1)}>
                    −
                  </button>
                  <span className="w-6 text-center text-sm">{item.quantity}</span>
                  <button type="button" className={buttonClass("secondary", "sm")} aria-label={w["ordering.cart.more"]} onClick={() => cart.setQuantity(item.key, item.quantity + 1)}>
                    +
                  </button>
                  <button type="button" className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={() => cart.remove(item.key)}>
                    {w["ordering.cart.remove"]}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {pricing?.problem ? <Notice tone="danger" className="mt-3">{pricing.problem}</Notice> : null}
          {pricing?.minimum ? <Notice tone="danger" className="mt-3">{pricing.minimum}</Notice> : null}
          {pricing?.deliveryMinimum ? <Notice tone="danger" className="mt-3">{pricing.deliveryMinimum}</Notice> : null}
          {pricing ? (
            <dl className="mt-4 flex flex-col gap-1.5 border-t border-border pt-4 text-sm">
              <Row label={w["ordering.totals.subtotal"]} value={money(pricing.totals.subtotalMinor)} />
              {fulfillment === "delivery" && pricing.delivery?.ok ? <Row label={w["ordering.totals.delivery"]} value={money(pricing.totals.deliveryMinor)} /> : null}
              {pricing.totals.taxMinor > 0 ? <Row label={data.taxLine} value={money(pricing.totals.taxMinor)} /> : null}
              {pricing.totals.tipMinor > 0 ? <Row label={w["ordering.totals.tip"]} value={money(pricing.totals.tipMinor)} /> : null}
              <Row label={w["ordering.totals.total"]} value={money(pricing.totals.totalMinor)} strong />
            </dl>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">{w["ordering.cart.checking"]}</p>
          )}
        </section>
        <div ref={problemRef}>{result?.problem ? <Notice tone="danger">{result.problem}</Notice> : null}</div>
        <Button form="checkout" size="lg" disabled={blocked || placing || checking}>
          {placing ? w["ordering.checkout.placing"] : payment === "card" ? w["ordering.checkout.placeAndPay"] : w["ordering.checkout.place"]}
        </Button>
      </aside>
    </main>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? "mt-1 border-t border-border pt-2 text-base font-semibold" : "text-muted-foreground"}`}>
      <dt>{label}</dt>
      <dd className={strong ? "text-foreground" : ""}>{value}</dd>
    </div>
  );
}

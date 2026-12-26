// Checkout: the cart, pickup, delivery or shipping, when or where to, the
// customer's details, a tip and how to pay. Card orders go on to Stripe's
// page; the rest go straight to the order's own page.
import { useEffect, useMemo, useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { fillWords, wordsFor } from "../../../admin/index.js";
import { formatAddress, type PostalAddress } from "../../../core/index.js";
import { clientIp, getPageMeta, getTueely, overLimit } from "../../../server/index.js";
import {
  Button,
  buttonClass,
  Choice,
  ChoiceCard,
  ChoiceGroup,
  Field,
  formatPrice,
  IconCalendarDays,
  IconCheck,
  IconClock,
  IconCreditCard,
  IconLock,
  IconPackage,
  IconShoppingBag,
  IconTruck,
  IconWallet,
  Input,
  Notice,
  PageHeader,
  Select,
  TextArea,
  useAnswer,
  type PageHandle,
} from "../../../ui/index.js";
import { Stepper } from "../cart-panel.js";
import { cartForServer, useCart } from "../cart.js";
import {
  createCheckoutSession,
  expireOrder,
  getOrderByToken,
  guestHashOf,
  mailAboutOrder,
  newGuest,
  orderingConfig,
  placeOrder,
  problemText,
  readCartInput,
  releaseCheckout,
  setStripeSession,
  settlePaid,
  settleStalePaymentsLater,
  shipToChoices,
  stripeKeys,
  type OrderWithLines,
  type StripeLine,
} from "../server.js";
import { ShipTo } from "../ship-to.js";
import { TotalsList, type TotalRow } from "../totals-list.js";
import type { CartPricing } from "./api-cart.js";

// The order and its button to pay stay in the corner where the help button is.
export const handle: PageHandle = { tueely: { help: "small" } };

const WORDS = [
  "ordering.checkout.title",
  "ordering.cart.title",
  "ordering.cart.empty",
  "ordering.cart.emptyHint",
  "ordering.cart.browse",
  "ordering.cart.remove",
  "ordering.cart.less",
  "ordering.cart.more",
  "ordering.cart.checking",
  "ordering.checkout.addMore",
  "ordering.checkout.how",
  "ordering.checkout.howAll",
  "ordering.checkout.shippingAbout",
  "ordering.checkout.rate",
  "ordering.checkout.needPlace",
  "ordering.checkout.free",
  "ordering.fulfillment.shipping",
  "ordering.totals.shipping",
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
  "ordering.checkout.laterAbout",
  "ordering.checkout.needAddress",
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
  "ordering.payment.cardAbout",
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
    pickupFrom: site.site.contact?.address ? formatAddress(site.site.contact.address) : null,
    deliveryAbout: site.t("ordering.checkout.deliveryAbout", { km: config.deliveryRadiusKm }),
    delivery: config.delivery,
    shipping: config.shipping ? shipToChoices(site, config.shipping) : null,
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
  const how = text("fulfillment", 10);
  const result = await placeOrder(
    tueely,
    config,
    {
      fulfillment: how === "delivery" || how === "shipping" ? how : "pickup",
      when: text("when", 40) || "asap",
      address: text("address", 200),
      addressDetails: text("addressDetails", 200),
      shipTo: { line1: text("line1", 200), line2: text("line2", 200), city: text("city", 200), region: text("region", 100), postalCode: text("postalCode", 20), country: text("country", 2) },
      rateId: text("rateId", 24),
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
  if (order.paymentMethod !== "card") {
    mailAboutOrder(tueely, order);
    return redirect(`${orderPage}?placed=1`, { headers });
  }
  if (order.totalMinor === 0) {
    await settlePaid(tueely, order.id, { paymentIntent: null, sessionId: "", amountMinor: 0 });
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
  if (order.deliveryMinor > 0) {
    const { shipping } = order;
    lines.push({ name: t(shipping ? "ordering.totals.shipping" : "ordering.totals.delivery"), ...(shipping ? { description: [shipping.method, shipping.takes].filter(Boolean).join(", ") } : {}), unitMinor: order.deliveryMinor, quantity: 1 });
  }
  if (!order.taxIncluded && order.taxMinor > 0) lines.push({ name: t("ordering.totals.tax", { label: taxLabel }), unitMinor: order.taxMinor, quantity: 1 });
  if (order.tipMinor > 0) lines.push({ name: t("ordering.totals.tip"), unitMinor: order.tipMinor, quantity: 1 });
  return lines;
}

type How = "pickup" | "delivery" | "shipping";
type Tip = { kind: "none" } | { kind: "percent"; percent: number };

export default function CheckoutPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const cart = useCart();
  const { words: w, currency, locale } = data;
  const money = (minor: number) => formatPrice(minor, currency, locale);

  const hows = [
    { value: "pickup" as const, isOn: data.pickup, detail: data.pickupFrom, Icon: IconShoppingBag },
    { value: "delivery" as const, isOn: data.delivery, detail: data.deliveryAbout, Icon: IconTruck },
    { value: "shipping" as const, isOn: data.shipping !== null, detail: w["ordering.checkout.shippingAbout"], Icon: IconPackage },
  ].filter((how) => how.isOn);
  const [fulfillment, setFulfillment] = useState<How>(hows[0]?.value ?? "pickup");
  const [shipTo, setShipTo] = useState<PostalAddress>({ line1: "", line2: "", city: "", region: "", postalCode: "", country: data.shipping?.start ?? "" });
  const [rateId, setRateId] = useState("");
  const [address, setAddress] = useState("");
  const [checkedAddress, setCheckedAddress] = useState("");
  const [when, setWhen] = useState("asap");
  const [day, setDay] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip>({ kind: "none" });
  const [wantsToPay, setWantsToPay] = useState<"card" | "in_store">(data.payOnline ? "card" : "in_store");
  const [pricing, setPricing] = useState<CartPricing | null>(null);
  const [checking, setChecking] = useState(false);
  const answer = useAnswer(result);

  const isDelivery = fulfillment === "delivery";
  const isSent = fulfillment === "shipping";
  // A parcel is paid for before it goes, and nobody at the door to tip.
  const payment = isSent ? "card" : wantsToPay;
  const subtotal = pricing?.totals.subtotalMinor ?? cart.subtotalMinor;
  const tipMinor = tip.kind === "percent" && !isSent ? Math.round((subtotal * tip.percent) / 100) : 0;
  const { country, region } = shipTo;
  const cartKey = useMemo(() => JSON.stringify(cartForServer(cart.items)), [cart.items]);

  useEffect(() => {
    if (!cart.ready || cart.items.length === 0) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setChecking(true);
      fetch(data.cartApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: JSON.parse(cartKey) as unknown, fulfillment, address: fulfillment === "delivery" ? checkedAddress : "", ...(fulfillment === "shipping" ? { country, region, rateId } : {}), tipMinor }),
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
  }, [cart.ready, cartKey, fulfillment, checkedAddress, country, region, rateId, tipMinor, data.cartApi]);

  // Keep the chosen time one that's still offered.
  const days = pricing?.days ?? [];
  const chosenDay = days.find((entry) => entry.date === day) ?? days[0] ?? null;
  useEffect(() => {
    if (!pricing || isSent) return;
    if (when === "asap" && !pricing.asap.ok) {
      const first = pricing.days[0]?.times[0];
      setWhen(first ? first.value : "asap");
      setDay(pricing.days[0]?.date ?? null);
    } else if (when !== "asap" && !pricing.days.some((entry) => entry.times.some((time) => time.value === when))) {
      setWhen(pricing.asap.ok ? "asap" : (pricing.days[0]?.times[0]?.value ?? "asap"));
    }
  }, [pricing, when, isSent]);

  if (!cart.ready) return <main className="min-h-[70vh]" aria-busy="true" />;

  if (cart.items.length === 0) {
    return (
      <main className="pb-24">
        <PageHeader quiet title={w["ordering.cart.empty"]} intro={w["ordering.cart.emptyHint"]}>
          {data.cancelled ? <Notice>{w["ordering.checkout.cancelled"]}</Notice> : null}
          <Link to={data.catalogHref} className={`${buttonClass("primary", "lg")} justify-self-start`}>
            {w["ordering.cart.browse"]}
          </Link>
        </PageHeader>
      </main>
    );
  }

  const placing = navigation.state === "submitting";
  const sending = isSent && pricing?.shipping?.ok ? pricing.shipping : null;
  const chosenRate = sending?.rates.some((rate) => rate.id === rateId) ? rateId : (sending?.chosen ?? "");
  const canGetIt = isSent ? sending !== null : (!isDelivery || pricing?.delivery?.ok === true) && (when !== "asap" || pricing?.asap.ok === true);
  const blocked = !data.accepting || !pricing?.ok || !canGetIt || Boolean(pricing?.minimum) || Boolean(pricing?.deliveryMinimum);
  const payText = (value: "card" | "in_store") => (value === "in_store" && isDelivery ? w["ordering.payment.atDoor"] : w[`ordering.payment.${value}`]);
  const payIcon = { card: <IconCreditCard className="size-5.5" />, in_store: <IconWallet className="size-5.5" /> };
  const error = (field: string) => (result?.field === field ? result.problem : undefined);
  const totals: TotalRow[] = pricing
    ? [
        { label: w["ordering.totals.subtotal"], value: money(pricing.totals.subtotalMinor) },
        ...(isDelivery && pricing.delivery?.ok ? [{ label: w["ordering.totals.delivery"], value: money(pricing.totals.deliveryMinor) }] : []),
        ...(sending ? [{ label: w["ordering.totals.shipping"], value: pricing.totals.deliveryMinor === 0 ? w["ordering.checkout.free"] : money(pricing.totals.deliveryMinor) }] : []),
        ...(pricing.totals.taxMinor > 0 ? [{ label: data.taxLine, value: money(pricing.totals.taxMinor) }] : []),
        ...(pricing.totals.tipMinor > 0 ? [{ label: w["ordering.totals.tip"], value: money(pricing.totals.tipMinor) }] : []),
        { label: w["ordering.totals.total"], value: money(pricing.totals.totalMinor), strong: true },
      ]
    : [];

  return (
    <main ref={answer} className="pb-20 lg:pb-28">
      <PageHeader quiet title={w["ordering.checkout.title"]} back={{ href: data.catalogHref, label: w["ordering.checkout.addMore"] }} />
      <div className="site-width grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem] xl:gap-x-24">
        <div className="grid min-w-0 gap-10">
          {data.cancelled || !data.accepting || data.checkoutNote ? (
            <div className="grid gap-3">
              {data.cancelled ? <Notice>{w["ordering.checkout.cancelled"]}</Notice> : null}
              {!data.accepting ? <Notice tone="danger">{data.pauseMessage}</Notice> : null}
              {data.checkoutNote ? <Notice>{data.checkoutNote}</Notice> : null}
            </div>
          ) : null}

          {/* What's sent is in the hidden fields. The "choose-" ones only share a name so the arrow keys move between them. */}
          <Form method="post" className="grid min-w-0 gap-11" id="checkout">
            <input type="hidden" name="cart" value={cartKey} />
            <input type="hidden" name="expectedTotal" value={pricing?.totals.totalMinor ?? ""} />
            <input type="hidden" name="fulfillment" value={fulfillment} />
            <input type="hidden" name="when" value={when} />
            <input type="hidden" name="address" value={isDelivery ? checkedAddress : ""} />
            <input type="hidden" name="tipMinor" value={tipMinor} />
            <input type="hidden" name="payment" value={payment} />
            {isSent ? <input type="hidden" name="rateId" value={chosenRate} /> : null}

            {hows.length > 1 ? (
              <ChoiceGroup legend={data.shipping ? w["ordering.checkout.howAll"] : w["ordering.checkout.how"]}>
                <div className={`grid gap-3 ${hows.length === 2 ? "sm:grid-cols-2" : ""}`}>
                  {hows.map(({ value, detail, Icon }) => (
                    <ChoiceCard key={value} title={w[`ordering.fulfillment.${value}`]} detail={detail} icon={<Icon className="size-5.5" />} name="choose-how" value={value} checked={fulfillment === value} onChange={() => setFulfillment(value)} />
                  ))}
                </div>
              </ChoiceGroup>
            ) : null}

            {isSent && data.shipping ? (
              <>
                <ShipTo choices={data.shipping} value={shipTo} onChange={(next) => setShipTo((before) => ({ ...before, ...next }))} error={error} />
                <ChoiceGroup legend={w["ordering.checkout.rate"]} hint={data.shipping.note || null} error={pricing?.shipping?.ok === false ? pricing.shipping.message : error("rate")}>
                  {sending ? (
                    <div className="grid gap-3">
                      {sending.rates.map((rate) => (
                        <ChoiceCard key={rate.id} title={rate.name} detail={rate.takes} aside={rate.price} name="choose-rate" value={rate.id} checked={rate.id === chosenRate} onChange={() => setRateId(rate.id)} />
                      ))}
                    </div>
                  ) : pricing && !pricing.shipping ? (
                    <p className="text-[0.9375rem] text-muted-foreground">{w["ordering.checkout.needPlace"]}</p>
                  ) : null}
                </ChoiceGroup>
              </>
            ) : null}

            {isDelivery ? (
              <ChoiceGroup legend={w["ordering.checkout.address"]}>
                <div className="grid gap-5">
                  <Field label={w["ordering.checkout.addressHint"]} error={pricing?.delivery && !pricing.delivery.ok ? pricing.delivery.message : undefined}>
                    {(ids) => (
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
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
                        <Button type="button" tone="secondary" onClick={() => setCheckedAddress(address.trim())}>
                          {w["ordering.checkout.checkAddress"]}
                        </Button>
                      </div>
                    )}
                  </Field>
                  {pricing?.delivery?.ok ? (
                    <p role="status" className="-mt-2 flex items-center gap-2 text-[0.9375rem] font-semibold text-success">
                      <IconCheck className="size-5 shrink-0" />
                      {fillWords(w["ordering.delivery.ok"], { km: pricing.delivery.km.toFixed(1) })}
                    </p>
                  ) : null}
                  <Field label={w["ordering.checkout.addressDetails"]}>{(ids) => <Input {...ids} name="addressDetails" maxLength={200} />}</Field>
                </div>
              </ChoiceGroup>
            ) : null}

            {isSent ? null : (
              <ChoiceGroup legend={w["ordering.checkout.when"]}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ChoiceCard title={w["ordering.checkout.asap"]} detail={pricing?.asap.text} icon={<IconClock className="size-5.5" />} name="choose-when" value="asap" checked={when === "asap"} disabled={pricing ? !pricing.asap.ok : false} onChange={() => setWhen("asap")} />
                  <ChoiceCard
                    title={w["ordering.checkout.later"]}
                    detail={w["ordering.checkout.laterAbout"]}
                    icon={<IconCalendarDays className="size-5.5" />}
                    name="choose-when"
                    value="later"
                    checked={when !== "asap"}
                    disabled={days.length === 0}
                    onChange={() => setWhen(chosenDay?.times[0]?.value ?? "asap")}
                  />
                </div>
                {when !== "asap" && chosenDay ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field label={w["ordering.checkout.day"]}>
                      {(ids) => (
                        <Select
                          {...ids}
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
                        </Select>
                      )}
                    </Field>
                    <Field label={w["ordering.checkout.time"]}>
                      {(ids) => (
                        <Select {...ids} value={when} onChange={(event) => setWhen(event.target.value)}>
                          {chosenDay.times.map((time) => (
                            <option key={time.value} value={time.value}>
                              {time.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </div>
                ) : null}
                {pricing && days.length === 0 && !pricing.asap.ok ? <p className="mt-3 text-[0.9375rem] text-muted-foreground">{w["ordering.checkout.noSlots"]}</p> : null}
              </ChoiceGroup>
            )}

            <ChoiceGroup legend={w["ordering.checkout.contact"]}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={w["ordering.checkout.name"]} error={error("name")} className="sm:col-span-2">
                  {(ids) => <Input {...ids} name="name" autoComplete="name" required maxLength={80} />}
                </Field>
                <Field label={w["ordering.checkout.phone"]} hint={w["ordering.checkout.phoneHint"]} error={error("phone")}>
                  {(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" required maxLength={40} />}
                </Field>
                <Field label={payment === "card" ? w["ordering.checkout.email"] : `${w["ordering.checkout.email"]} (${w["core.admin.optional"]})`} hint={w["ordering.checkout.emailHint"]} error={error("email")}>
                  {(ids) => <Input {...ids} name="email" type="email" autoComplete="email" required={payment === "card"} maxLength={120} />}
                </Field>
                <Field label={w["ordering.checkout.notes"]} className="sm:col-span-2">
                  {(ids) => <TextArea {...ids} name="notes" rows={2} maxLength={500} />}
                </Field>
              </div>
            </ChoiceGroup>

            {data.tipPercents.length > 0 && !isSent ? (
              <ChoiceGroup legend={w["ordering.checkout.tip"]}>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(4.75rem,1fr))] gap-2 sm:max-w-lg">
                  <Choice name="choose-tip" value="0" checked={tip.kind === "none"} onChange={() => setTip({ kind: "none" })} className="min-h-14 px-2!">
                    {w["ordering.checkout.noTip"]}
                  </Choice>
                  {data.tipPercents.map((percent) => (
                    <Choice key={percent} name="choose-tip" value={percent} checked={tip.kind === "percent" && tip.percent === percent} onChange={() => setTip({ kind: "percent", percent })} className="type-figures min-h-14 flex-col px-2! leading-tight">
                      {percent}%<span className="text-[0.8125rem] font-normal opacity-75">{money(Math.round((subtotal * percent) / 100))}</span>
                    </Choice>
                  ))}
                </div>
              </ChoiceGroup>
            ) : null}

            <ChoiceGroup legend={w["ordering.checkout.pay"]} error={error("payment")}>
              {data.payOnline && data.payInStore && !isSent ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(["card", "in_store"] as const).map((value) => (
                    <ChoiceCard key={value} name="choose-pay" value={value} title={payText(value)} icon={payIcon[value]} checked={payment === value} onChange={() => setWantsToPay(value)} />
                  ))}
                </div>
              ) : (
                <p className="flex items-center gap-3 font-semibold">
                  <span className="text-muted-foreground">{payIcon[payment]}</span>
                  {payText(payment)}
                </p>
              )}
            </ChoiceGroup>
          </Form>
        </div>

        <aside className="grid gap-6 rounded-card bg-muted p-5 sm:p-7 lg:sticky lg:top-clear">
          <h2 className="display-sm">{w["ordering.cart.title"]}</h2>
          <ul className="border-t border-foreground/15">
            {cart.items.map((item) => (
              <li key={item.key} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 border-b border-foreground/15 py-4 ${pricing?.problemItem === item.itemId ? "text-danger" : ""}`}>
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{item.name}</p>
                  {item.optionText ? <p className="mt-0.5 text-sm text-muted-foreground">{item.optionText}</p> : null}
                  {item.notes ? <p className="mt-0.5 text-sm italic text-muted-foreground">{item.notes}</p> : null}
                </div>
                <p className="type-figures text-right font-semibold">{money(item.unitPriceMinor * item.quantity)}</p>
                <Stepper
                  quantity={item.quantity}
                  less={`${w["ordering.cart.less"]}: ${item.name}`}
                  more={`${w["ordering.cart.more"]}: ${item.name}`}
                  onChange={(quantity) => cart.setQuantity(item.key, quantity)}
                  className="bg-card"
                />
                <button type="button" className="tap-box cursor-pointer justify-self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => cart.remove(item.key)}>
                  {w["ordering.cart.remove"]}
                </button>
              </li>
            ))}
          </ul>
          {pricing ? <TotalsList rows={totals} /> : <p className="text-[0.9375rem] text-muted-foreground">{w["ordering.cart.checking"]}</p>}
          <div className="grid gap-3 empty:hidden">
            {[pricing?.problem, pricing?.minimum, pricing?.deliveryMinimum, result?.problem].map((problem) =>
              problem ? (
                <Notice key={problem} tone="danger">
                  {problem}
                </Notice>
              ) : null,
            )}
          </div>
          <div className="grid gap-3">
            <Button form="checkout" size="lg" className="w-full" disabled={blocked || placing || checking}>
              {payment === "card" ? <IconLock className="size-4.5" /> : null}
              {placing ? w["ordering.checkout.placing"] : payment === "card" ? w["ordering.checkout.placeAndPay"] : w["ordering.checkout.place"]}
            </Button>
            {isDelivery && !pricing?.delivery ? (
              <p className="text-center text-sm text-muted-foreground">{w["ordering.checkout.needAddress"]}</p>
            ) : isSent && pricing && !pricing.shipping ? (
              <p className="text-center text-sm text-muted-foreground">{w["ordering.checkout.needPlace"]}</p>
            ) : payment === "card" ? (
              <p className="text-center text-sm text-muted-foreground">{w["ordering.payment.cardAbout"]}</p>
            ) : null}
          </div>
        </aside>
      </div>
    </main>
  );
}

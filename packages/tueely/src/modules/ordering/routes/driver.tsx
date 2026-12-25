// The driver's list, full screen on a phone: what to take where, with
// directions and the customer's number, and what to collect at the door.
import { useEffect } from "react";
import { useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { EmptyState, StaffScreen, wordsFor } from "../../../admin/index.js";
import { staffScreen } from "../../../admin/server.js";
import { phoneHref } from "../../../core/index.js";
import { formText, getTueely, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, formatPrice, IconCheck, IconMapPin, IconPhone, Notice, STAFF_PAGE } from "../../../ui/index.js";
import { advanceOrder, directionsUrl, listDeliveries, problemText, whenText } from "../server.js";

export const handle = STAFF_PAGE;

const WORDS = [
  "ordering.driver.title",
  "ordering.driver.none",
  "ordering.driver.start",
  "ordering.driver.delivered",
  "ordering.driver.directions",
  "ordering.driver.call",
  "ordering.driver.paidAlready",
  "ordering.driver.done",
  "ordering.driver.notReady",
] as const;

export const meta: MetaFunction = () => [{ name: "robots", content: "noindex, nofollow" }];

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.deliver");
  const { db, site } = getTueely(context);
  const orders = await listDeliveries(db);
  const { currency, locale } = site.site;
  const now = Date.now();
  return {
    frame: staffScreen(context, staff),
    words: wordsFor(site.t, WORDS),
    orders: orders.map((order) => ({
      id: order.id,
      code: order.code,
      status: order.status,
      customer: order.customerName,
      phone: order.customerPhone ? phoneHref(order.customerPhone) : null,
      address: [order.address, order.addressDetails].filter(Boolean).join(", "),
      directions: directionsUrl(order),
      due: order.promisedAt ? whenText(site, order.promisedAt, now) : null,
      notes: order.notes,
      collect: order.paidMinor === 0 && order.totalMinor > 0 ? site.t("ordering.driver.collect", { amount: formatPrice(order.totalMinor, currency, locale) }) : null,
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.deliver");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const to = formText(form, "to", 20);
  if (to !== "out_for_delivery" && to !== "completed") return { ok: false as const, message: site.t("ordering.problem.cantMove") };
  const order = await db.prepare("SELECT fulfillment FROM ordering_orders WHERE id = ?").bind(formText(form, "id", 40)).first<{ fulfillment: string }>();
  if (order?.fulfillment !== "delivery") return { ok: false as const, message: site.t("ordering.problem.notFound") };
  const result = await advanceOrder(db, formText(form, "id", 40), to, staff.name);
  return result.ok ? { ok: true as const } : { ok: false as const, message: problemText(site, result.problem) };
}

export default function DriverPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w } = data;
  const revalidator = useRevalidator();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && revalidator.state === "idle") void revalidator.revalidate();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [revalidator]);
  const open = data.orders.filter((order) => order.status !== "completed");
  const done = data.orders.filter((order) => order.status === "completed");
  return (
    <StaffScreen frame={data.frame} title={w["ordering.driver.title"]}>
      <div className="mx-auto grid max-w-xl gap-4 p-4 sm:py-8">
        {open.length === 0 ? (
          <div className="rounded-[min(var(--radius-card),1rem)] bg-card">
            <EmptyState>{w["ordering.driver.none"]}</EmptyState>
          </div>
        ) : null}
        {open.map((order) => (
          <Delivery key={order.id} order={order} words={w} />
        ))}
        {done.length > 0 ? (
          <section className="mt-4">
            <h2 className="mb-3 font-bold">{w["ordering.driver.done"]}</h2>
            <ul className="overflow-hidden rounded-[min(var(--radius-card),1rem)] border border-border bg-card">
              {done.map((order) => (
                <li key={order.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 border-b border-border px-4 py-3 text-[0.9375rem] leading-snug last:border-0">
                  <IconCheck className="mt-0.5 size-4.5 text-success" />
                  <span>
                    <span className="font-semibold">{order.customer || order.code}</span>
                    <span className="block text-sm text-muted-foreground">{order.address}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </StaffScreen>
  );
}

type DeliveryRow = Awaited<ReturnType<typeof loader>>["orders"][number];

/** One door to go to. The big buttons are for a thumb, on a phone held in one hand. */
function Delivery({ order, words: w }: { order: DeliveryRow; words: Awaited<ReturnType<typeof loader>>["words"] }) {
  const fetcher = useFetcher<typeof action>();
  // A new order hasn't been accepted by the kitchen yet: nothing to do until it is.
  const next = order.status === "out_for_delivery" ? "completed" : order.status === "accepted" ? "out_for_delivery" : null;
  const isOut = order.status === "out_for_delivery";
  return (
    <article className={`overflow-hidden rounded-[min(var(--radius-card),1rem)] border bg-card ${isOut ? "border-primary" : "border-border"}`}>
      <header className={`flex items-center justify-between gap-3 px-4 py-3 ${isOut ? "bg-primary text-primary-foreground" : "bg-foreground/6"}`}>
        <span className="type-number text-2xl leading-none">{order.code}</span>
        <span className="text-right text-sm font-bold leading-tight">{order.status === "new" ? w["ordering.driver.notReady"] : order.due}</span>
      </header>
      <div className="grid gap-4 p-4">
        <div>
          <p className="text-xl font-bold leading-snug">{order.address}</p>
          {order.customer ? <p className="mt-1 text-[0.9375rem] text-muted-foreground">{order.customer}</p> : null}
        </div>
        {order.notes ? <p className="rounded-[0.5rem] bg-accent px-3.5 py-2.5 text-[0.9375rem] font-medium leading-snug text-accent-foreground">{order.notes}</p> : null}
        <p className={order.collect ? "text-lg font-bold text-danger" : "text-[0.9375rem] text-muted-foreground"}>{order.collect ?? w["ordering.driver.paidAlready"]}</p>
        {fetcher.data && !fetcher.data.ok ? <Notice tone="danger">{fetcher.data.message}</Notice> : null}
        <div className="grid grid-cols-2 gap-2.5">
          {order.directions ? (
            <a href={order.directions} target="_blank" rel="noopener" className={`${buttonClass("secondary", "lg")} px-3!`}>
              <IconMapPin className="size-5" />
              {w["ordering.driver.directions"]}
            </a>
          ) : null}
          {order.phone ? (
            <a href={order.phone} className={`${buttonClass("secondary", "lg")} px-3!`}>
              <IconPhone className="size-5" />
              {w["ordering.driver.call"]}
            </a>
          ) : null}
          {next ? (
            <fetcher.Form method="post" className="col-span-2">
              <input type="hidden" name="id" value={order.id} />
              <input type="hidden" name="to" value={next} />
              <Button size="lg" className="w-full" disabled={fetcher.state !== "idle"}>
                {next === "completed" ? w["ordering.driver.delivered"] : w["ordering.driver.start"]}
              </Button>
            </fetcher.Form>
          ) : null}
        </div>
      </div>
    </article>
  );
}

// The order board: new orders, what's being made, what's ready or on the
// way, and what's done. It checks for new orders every 15 seconds, and can
// chime when one comes in. Staff who may can add busy time or pause orders.
import { useEffect, useRef, useState } from "react";
import { Link, useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, wordsFor } from "../../../admin/index.js";
import { dateFormat, formatTime } from "../../../core/index.js";
import { formInteger, formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, formatPrice, IconBell, IconPackage, IconReceipt, IconShoppingBag, IconTruck, MoreLink, Notice, Select, Switch } from "../../../ui/index.js";
import { partyText, todaysBookings } from "../../bookings/server.js";
import { addressText, advanceOrder, dueText, listBoard, nextStatuses, orderingConfig, problemText, settleStalePaymentsLater, sinceText, statusText, type OrderStatus } from "../server.js";

const WORDS = [
  "ordering.admin.board",
  "ordering.admin.boardAbout",
  "ordering.board.new",
  "ordering.board.making",
  "ordering.board.ready",
  "ordering.board.done",
  "ordering.board.empty",
  "ordering.board.none",
  "ordering.board.all",
  "ordering.board.late",
  "ordering.board.delay",
  "ordering.board.onTime",
  "ordering.board.details",
  "ordering.board.sound",
  "ordering.board.busy",
  "ordering.board.busyNone",
  "ordering.board.pause",
  "ordering.board.resume",
  "ordering.board.pausedNow",
  "ordering.board.paid",
  "ordering.board.test",
  "ordering.board.send",
  "ordering.fulfillment.pickup",
  "ordering.fulfillment.delivery",
  "ordering.fulfillment.shipping",
  "ordering.fulfillment.counter",
  "ordering.action.accepted",
  "ordering.action.ready",
  "ordering.action.out_for_delivery",
  "ordering.action.completed",
] as const;

const BUSY_CHOICES = [0, 10, 20, 30, 45, 60] as const;
const DELAYS = [0, 5, 10, 15, 20, 30] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.orders");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  // Card checkouts whose webhook never came: closed while the board is open.
  settleStalePaymentsLater(tueely);
  // Today's confirmed bookings, when the site takes them and this person may see them.
  const showBookings = site.has("bookings") && staff.permissions.has("bookings.manage");
  const [orders, config, waiting, bookings] = await Promise.all([
    listBoard(db),
    orderingConfig(tueely),
    db.prepare("SELECT COUNT(*) AS count FROM ordering_orders WHERE status = 'pending_payment'").first<{ count: number }>(),
    showBookings ? todaysBookings(db, site.site.timezone) : Promise.resolve(null),
  ]);
  const { currency, locale } = site.site;
  const now = Date.now();
  return {
    words: wordsFor(site.t, WORDS),
    bookings: bookings
      ? {
          title: site.t("bookings.admin.today"),
          href: site.href("bookings.inbox"),
          list: bookings.map((booking) => ({ id: booking.id, time: formatTime(booking.time, locale), name: booking.name, party: partyText(site, booking.partySize), notes: booking.notes })),
        }
      : null,
    canPause: staff.permissions.has("ordering.pause"),
    paused: config.paused,
    busyMinutes: config.timing.busyMinutes,
    waiting: (waiting?.count ?? 0) > 0 ? site.t("ordering.board.waitingPayment", { count: waiting?.count ?? 0 }) : null,
    updated: site.t("ordering.board.updated", { time: dateFormat(locale, { timeStyle: "short", timeZone: site.site.timezone }).format(now) }),
    newCount: orders.filter((order) => order.status === "new").length,
    newestNew: orders.filter((order) => order.status === "new").reduce((latest, order) => (order.createdAt > latest ? order.createdAt : latest), ""),
    orders: orders.map((order) => ({
      id: order.id,
      code: order.code,
      status: order.status,
      fulfillment: order.fulfillment,
      customer: order.customerName,
      notes: order.notes,
      href: site.href("ordering.adminOrder", { id: order.id }),
      due: order.promisedAt ? dueText(site, { promisedAt: order.promisedAt, scheduledFor: order.scheduledFor }, now) : null,
      // A parcel has no time to be ready by: how long it's been waiting says more.
      ordered: order.promisedAt ? null : site.t("ordering.board.ordered", { time: sinceText(site, order.createdAt, now) }),
      late: order.promisedAt !== null && (order.status === "new" || order.status === "accepted") && Date.parse(order.promisedAt) < now,
      // Sending a parcel asks who carries it, on the order's own page.
      next: order.fulfillment === "shipping" && order.status === "accepted" ? [] : nextStatuses(order.status, order.fulfillment),
      sendHref: order.fulfillment === "shipping" && order.status === "accepted" ? `${site.href("ordering.adminOrder", { id: order.id })}#send` : null,
      total: formatPrice(order.totalMinor, currency, locale),
      toPay: order.paidMinor === 0 && order.totalMinor > 0 && order.status !== "cancelled" ? site.t("ordering.board.toPay", { amount: formatPrice(order.totalMinor, currency, locale) }) : null,
      isTest: order.isTest,
      address: addressText(site, order),
      statusText: statusText(site, order),
      lines: order.lines.map((line) => ({ id: line.id, quantity: line.quantity, name: line.name, options: line.options.map((option) => option.name).join(", "), notes: line.notes })),
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  if (intent === "busy" || intent === "pause" || intent === "resume") {
    const staff = await requireStaff(context, request, "ordering.pause");
    const { db, site, settings } = getTueely(context);
    if (intent === "busy") {
      const minutes = Math.max(0, Math.min(240, formInteger(form, "minutes") ?? 0));
      await settings.set("ordering.busyMinutes", minutes);
      await logActivity(db, { actor: staff.name, module: "ordering", summary: site.t("ordering.activity.busy", { minutes }) });
    } else {
      await settings.set("ordering.paused", intent === "pause");
      await logActivity(db, { actor: staff.name, module: "ordering", summary: site.t(intent === "pause" ? "ordering.activity.paused" : "ordering.activity.resumed") });
    }
    return { ok: true as const };
  }
  const staff = await requireStaff(context, request, "ordering.orders");
  const { db, site } = getTueely(context);
  const to = formText(form, "to", 20) as OrderStatus;
  const result = await advanceOrder(db, formText(form, "id", 40), to, staff.name, { delayMinutes: formInteger(form, "delay") ?? 0 });
  return result.ok ? { ok: true as const } : { ok: false as const, message: problemText(site, result.problem) };
}

type BoardOrder = Awaited<ReturnType<typeof loader>>["orders"][number];

export default function AdminBoardPage() {
  const data = useLoaderData<typeof loader>();
  const { words: w } = data;
  const revalidator = useRevalidator();
  const settings = useFetcher<typeof action>();
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const lastNew = useRef(data.newestNew);

  useEffect(() => {
    setSound(window.localStorage.getItem("tueely.boardSound") === "1");
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (revalidator.state === "idle") void revalidator.revalidate();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [revalidator]);
  useEffect(() => {
    if (data.newestNew && data.newestNew > lastNew.current && sound) chime(audio);
    lastNew.current = data.newestNew;
  }, [data.newestNew, sound]);

  const open: Array<{ title: string; statuses: readonly OrderStatus[] }> = [
    { title: w["ordering.board.new"], statuses: ["new"] },
    { title: w["ordering.board.making"], statuses: ["accepted"] },
    { title: w["ordering.board.ready"], statuses: ["ready", "out_for_delivery"] },
  ];
  const done = data.orders.filter((order) => order.status === "completed" || order.status === "cancelled");

  return (
    <AdminPage
      title={w["ordering.admin.board"]}
      description={[data.updated, data.waiting].filter(Boolean).join(". ")}
      actions={
        <Switch
          label={
            <span className="flex items-center gap-2">
              <IconBell className="size-4.5 text-muted-foreground" />
              {w["ordering.board.sound"]}
            </span>
          }
          checked={sound}
          className="items-center! gap-3!"
          onChange={(event) => {
            setSound(event.target.checked);
            window.localStorage.setItem("tueely.boardSound", event.target.checked ? "1" : "0");
            if (event.target.checked) chime(audio);
          }}
        />
      }
    >
      {data.paused ? <Notice tone="danger">{w["ordering.board.pausedNow"]}</Notice> : null}
      {data.canPause ? (
        <settings.Form method="post" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[min(var(--radius-card),1rem)] border border-border bg-card px-5 py-3.5">
          <label className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] font-medium">
            {w["ordering.board.busy"]}
            <Select name="minutes" defaultValue={data.busyMinutes} className="h-9! w-auto!" onChange={(event) => settings.submit({ intent: "busy", minutes: event.target.value }, { method: "post" })}>
              {[...new Set([...BUSY_CHOICES, data.busyMinutes])]
                .sort((a, b) => a - b)
                .map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0 ? w["ordering.board.busyNone"] : `+${minutes}`}
                  </option>
                ))}
            </Select>
          </label>
          <Button name="intent" value={data.paused ? "resume" : "pause"} tone={data.paused ? "primary" : "secondary"} size="sm">
            {data.paused ? w["ordering.board.resume"] : w["ordering.board.pause"]}
          </Button>
        </settings.Form>
      ) : null}

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {open.map((column, index) => {
          const orders = data.orders.filter((order) => column.statuses.includes(order.status));
          return (
            <section key={column.title} className="grid content-start gap-3 rounded-[min(var(--radius-card),1rem)] bg-foreground/5 p-3">
              <h2 className="flex items-center justify-between gap-3 px-1.5 pt-1 font-bold">
                {column.title}
                <span className="type-figures min-w-6 rounded-full bg-foreground/10 px-2 text-center text-sm leading-6">{orders.length}</span>
              </h2>
              {orders.length === 0 ? <p className="px-1.5 pb-3 text-sm text-muted-foreground">{index === 0 ? w["ordering.board.empty"] : w["ordering.board.none"]}</p> : null}
              {orders.map((order) => (
                <Ticket key={order.id} order={order} words={w} />
              ))}
            </section>
          );
        })}
      </div>

      {data.bookings && data.bookings.list.length > 0 ? (
        <AdminSection flush title={data.bookings.title} actions={<MoreLink href={data.bookings.href} label={w["ordering.board.all"]} className="text-sm!" />}>
          <ul className="flex overflow-x-auto">
            {data.bookings.list.map((booking) => (
              <li key={booking.id} className="min-w-52 flex-1 border-r border-border px-5 py-4 last:border-0 sm:px-6">
                <p className="type-number text-xl leading-tight">{booking.time}</p>
                <p className="mt-1 text-[0.9375rem] font-semibold">{booking.name}</p>
                <p className="text-sm text-muted-foreground">{booking.party}</p>
                {booking.notes ? <p className="mt-1.5 text-sm leading-snug">{booking.notes}</p> : null}
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      {done.length > 0 ? (
        <AdminSection flush title={w["ordering.board.done"]}>
          <ul>
            {done.map((order) => (
              <li key={order.id} className="border-b border-border last:border-0">
                <Link to={order.href} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-3 text-[0.9375rem] hover:bg-muted/60 sm:grid-cols-[5.5rem_minmax(0,1fr)_7rem_6rem] sm:px-6">
                  <span className="type-number text-lg">{order.code}</span>
                  <span className="truncate font-medium">{order.customer || w[`ordering.fulfillment.${order.fulfillment}`]}</span>
                  <span className="hidden sm:block">
                    <Badge tone={order.status === "cancelled" ? "danger" : "success"}>{order.statusText}</Badge>
                  </span>
                  <span className="type-figures text-right font-semibold">{order.total}</span>
                </Link>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}
    </AdminPage>
  );
}

const HOW = { pickup: IconShoppingBag, delivery: IconTruck, shipping: IconPackage, counter: IconReceipt } as const;

/** One order as the kitchen reads it: its code and time across the top, what to make, and the button that moves it on. */
function Ticket({ order, words: w }: { order: BoardOrder; words: Awaited<ReturnType<typeof loader>>["words"] }) {
  const fetcher = useFetcher<typeof action>();
  const [delay, setDelay] = useState(0);
  const pending = fetcher.state !== "idle";
  const How = HOW[order.fulfillment];
  const top = order.late ? "bg-danger text-danger-foreground" : order.status === "new" ? "bg-primary text-primary-foreground" : "bg-muted";
  return (
    <article className={`overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border bg-card transition-opacity ${order.late ? "border-danger" : "border-border"} ${pending ? "opacity-60" : ""}`}>
      <header className={`flex items-center justify-between gap-3 px-4 py-2.5 ${top}`}>
        <Link to={order.href} aria-label={`${order.code}, ${w["ordering.board.details"]}`} className="tap-box type-number text-[1.375rem] leading-none underline-offset-4 hover:underline">
          {order.code}
        </Link>
        <span className="text-right text-sm font-bold leading-tight">
          {order.late ? `${w["ordering.board.late"]}. ` : ""}
          {order.due ?? order.ordered}
        </span>
      </header>
      <div className="grid gap-3.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="font-bold leading-snug">
            {order.customer}
            {order.isTest ? <Badge className="ml-2">{w["ordering.board.test"]}</Badge> : null}
          </p>
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <How className="size-4.5" />
            {order.status === "out_for_delivery" ? order.statusText : w[`ordering.fulfillment.${order.fulfillment}`]}
          </span>
        </div>
        {order.address ? <p className="-mt-2.5 text-sm leading-snug text-muted-foreground">{order.address}</p> : null}
        <ul className="grid gap-2">
          {order.lines.map((line) => (
            <li key={line.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 leading-snug">
              <span className="type-number text-lg leading-[1.2]">{line.quantity}</span>
              <span className="text-[0.9375rem]">
                <span className="font-semibold">{line.name}</span>
                {line.options ? <span className="block text-sm text-muted-foreground">{line.options}</span> : null}
                {line.notes ? <span className="mt-1 block w-fit rounded-[0.375rem] bg-accent px-2 py-1 text-sm font-semibold text-accent-foreground">{line.notes}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        {order.notes ? <p className="rounded-[0.5rem] bg-accent px-3 py-2 text-sm font-medium leading-snug text-accent-foreground">{order.notes}</p> : null}
        <p className="type-figures flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <span className="font-bold">{order.total}</span>
          <span className={`text-sm ${order.toPay ? "font-semibold text-danger" : "text-muted-foreground"}`}>{order.toPay ?? w["ordering.board.paid"]}</span>
        </p>
        {fetcher.data && !fetcher.data.ok ? <Notice tone="danger">{fetcher.data.message}</Notice> : null}
        {order.sendHref ? (
          <Link to={order.sendHref} className={`${buttonClass("secondary")} w-full`}>
            {w["ordering.board.send"]}
          </Link>
        ) : null}
        {order.next.length > 0 ? (
          <div className="flex items-center gap-2">
            {order.next.map((to) => (
              <fetcher.Form key={to} method="post" className="flex-1">
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="to" value={to} />
                <input type="hidden" name="delay" value={to === "accepted" ? delay : 0} />
                <Button disabled={pending} tone={order.status === "new" ? "primary" : "secondary"} className="w-full">
                  {w[`ordering.action.${to}` as "ordering.action.accepted"]}
                </Button>
              </fetcher.Form>
            ))}
            {order.status === "new" && order.due ? (
              <Select aria-label={w["ordering.board.delay"]} value={delay} onChange={(event) => setDelay(Number(event.target.value))} className="w-auto! shrink-0">
                {DELAYS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0 ? w["ordering.board.onTime"] : `+${minutes}`}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function chime(audio: { current: AudioContext | null }) {
  try {
    audio.current ??= new AudioContext();
    const context = audio.current;
    for (const [index, frequency] of [880, 1175].entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      gain.connect(context.destination);
      const start = context.currentTime + index * 0.18;
      gain.gain.setValueAtTime(0.25, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      oscillator.start(start);
      oscillator.stop(start + 0.5);
    }
  } catch {
    // No sound on this device.
  }
}

export { AdminErrorBoundary as ErrorBoundary };

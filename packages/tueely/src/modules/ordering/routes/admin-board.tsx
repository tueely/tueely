// The order board: new orders, what's being made, what's ready or on the
// way, and what's done. It checks for new orders every 15 seconds, and can
// chime when one comes in. Staff who may can add busy time or pause orders.
import { useEffect, useRef, useState } from "react";
import { Link, useFetcher, useLoaderData, useRevalidator, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, wordsFor } from "../../../admin/index.js";
import { formInteger, formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, formatPrice, Notice } from "../../../ui/index.js";
import { formatTime } from "../../../core/index.js";
import { partyText, todaysBookings } from "../../bookings/server.js";
import { advanceOrder, listBoard, nextStatuses, orderingConfig, problemText, settleStalePaymentsLater, whenText, type OrderStatus } from "../server.js";

const WORDS = [
  "ordering.admin.board",
  "ordering.admin.boardAbout",
  "ordering.board.new",
  "ordering.board.making",
  "ordering.board.ready",
  "ordering.board.done",
  "ordering.board.empty",
  "ordering.board.late",
  "ordering.board.delay",
  "ordering.board.details",
  "ordering.board.sound",
  "ordering.board.busy",
  "ordering.board.busyNone",
  "ordering.board.pause",
  "ordering.board.resume",
  "ordering.board.pausedNow",
  "ordering.board.paid",
  "ordering.board.test",
  "ordering.fulfillment.pickup",
  "ordering.fulfillment.delivery",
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
          list: bookings.map((booking) => ({ id: booking.id, text: `${formatTime(booking.time, locale)} · ${booking.name} · ${partyText(site, booking.partySize)}`, notes: booking.notes })),
        }
      : null,
    canPause: staff.permissions.has("ordering.pause"),
    paused: config.paused,
    busyMinutes: config.timing.busyMinutes,
    waiting: (waiting?.count ?? 0) > 0 ? site.t("ordering.board.waitingPayment", { count: waiting?.count ?? 0 }) : null,
    updated: site.t("ordering.board.updated", { time: new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: site.site.timezone }).format(now) }),
    newCount: orders.filter((order) => order.status === "new").length,
    newestNew: orders.filter((order) => order.status === "new").reduce((latest, order) => (order.createdAt > latest ? order.createdAt : latest), ""),
    orders: orders.map((order) => ({
      id: order.id,
      code: order.code,
      status: order.status,
      fulfillment: order.fulfillment,
      customer: order.customerName,
      phone: order.customerPhone,
      notes: order.notes,
      href: site.href("ordering.adminOrder", { id: order.id }),
      due: order.promisedAt ? site.t(order.scheduledFor ? "ordering.board.for" : "ordering.board.due", { time: whenText(site, order.promisedAt, now) }) : null,
      late: order.promisedAt !== null && (order.status === "new" || order.status === "accepted") && Date.parse(order.promisedAt) < now,
      next: nextStatuses(order.status, order.fulfillment),
      total: formatPrice(order.totalMinor, currency, locale),
      toPay: order.paidMinor === 0 && order.totalMinor > 0 && order.status !== "cancelled" ? site.t("ordering.board.toPay", { amount: formatPrice(order.totalMinor, currency, locale) }) : null,
      isTest: order.isTest,
      address: order.fulfillment === "delivery" ? [order.address, order.addressDetails].filter(Boolean).join(", ") : null,
      statusText: site.t(`ordering.status.${order.status}`),
      lines: order.lines.map((line) => ({ id: line.id, text: `${line.quantity} × ${line.name}`, options: line.options.map((option) => option.name).join(", "), notes: line.notes })),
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

  const columns: Array<{ title: string; statuses: readonly OrderStatus[] }> = [
    { title: w["ordering.board.new"], statuses: ["new"] },
    { title: w["ordering.board.making"], statuses: ["accepted"] },
    { title: w["ordering.board.ready"], statuses: ["ready", "out_for_delivery"] },
    { title: w["ordering.board.done"], statuses: ["completed", "cancelled"] },
  ];

  return (
    <AdminPage
      title={w["ordering.admin.board"]}
      description={data.updated}
      actions={
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sound}
            className="size-4 accent-[var(--color-primary)]"
            onChange={(event) => {
              setSound(event.target.checked);
              window.localStorage.setItem("tueely.boardSound", event.target.checked ? "1" : "0");
              if (event.target.checked) chime(audio);
            }}
          />
          {w["ordering.board.sound"]}
        </label>
      }
    >
      {data.paused ? <Notice tone="danger">{w["ordering.board.pausedNow"]}</Notice> : null}
      {data.waiting ? <p className="text-sm text-muted-foreground">{data.waiting}</p> : null}
      {data.canPause ? (
        <settings.Form method="post" className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-card p-4 text-sm">
          <label className="flex items-center gap-2">
            {w["ordering.board.busy"]}
            <select
              name="minutes"
              defaultValue={data.busyMinutes}
              className="rounded-lg border border-border bg-card px-2 py-1"
              onChange={(event) => settings.submit({ intent: "busy", minutes: event.target.value }, { method: "post" })}
            >
              {[...new Set([...BUSY_CHOICES, data.busyMinutes])].sort((a, b) => a - b).map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes === 0 ? w["ordering.board.busyNone"] : `+${minutes}`}
                </option>
              ))}
            </select>
          </label>
          <Button name="intent" value={data.paused ? "resume" : "pause"} tone={data.paused ? "primary" : "secondary"} size="sm" className="ml-auto">
            {data.paused ? w["ordering.board.resume"] : w["ordering.board.pause"]}
          </Button>
        </settings.Form>
      ) : null}

      {data.bookings && data.bookings.list.length > 0 ? (
        <section className="rounded-card border border-border bg-card p-4 text-sm">
          <h2 className="font-semibold text-foreground">
            <Link to={data.bookings.href} className="hover:text-primary">
              {data.bookings.title}
            </Link>
          </h2>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {data.bookings.list.map((booking) => (
              <li key={booking.id} className="text-foreground">
                {booking.text}
                {booking.notes ? <span className="text-muted-foreground"> · {booking.notes}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.orders.length === 0 ? <p className="text-muted-foreground">{w["ordering.board.empty"]}</p> : null}
      <div className="grid gap-4 lg:grid-cols-4">
        {columns.map((column) => {
          const orders = data.orders.filter((order) => column.statuses.includes(order.status));
          return (
            <section key={column.title} className="flex flex-col gap-3">
              <h2 className="flex items-center justify-between text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {column.title}
                <span>{orders.length}</span>
              </h2>
              {orders.map((order) => (
                <OrderCard key={order.id} order={order} words={w} />
              ))}
            </section>
          );
        })}
      </div>
    </AdminPage>
  );
}

function OrderCard({ order, words: w }: { order: BoardOrder; words: Awaited<ReturnType<typeof loader>>["words"] }) {
  const fetcher = useFetcher<typeof action>();
  const [delay, setDelay] = useState(0);
  const pending = fetcher.state !== "idle";
  const done = order.status === "completed" || order.status === "cancelled";
  return (
    <article className={`flex flex-col gap-3 rounded-card border bg-card p-4 text-sm ${order.late ? "border-danger" : "border-border"} ${done ? "opacity-70" : ""} ${pending ? "opacity-60" : ""}`}>
      <header className="flex items-start justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-base font-semibold text-foreground">{order.code}</span>
          <span className="text-muted-foreground">{order.customer}</span>
        </span>
        <span className="flex flex-col items-end gap-1">
          <Badge tone={order.fulfillment === "delivery" ? "accent" : "neutral"}>{w[`ordering.fulfillment.${order.fulfillment}`]}</Badge>
          {order.isTest ? <Badge>{w["ordering.board.test"]}</Badge> : null}
          {done ? <Badge tone={order.status === "cancelled" ? "danger" : "success"}>{order.statusText}</Badge> : null}
        </span>
      </header>
      {order.due ? (
        <p className={order.late ? "font-semibold text-danger" : "text-foreground"}>
          {order.due}
          {order.late ? ` · ${w["ordering.board.late"]}` : ""}
        </p>
      ) : null}
      {order.address ? <p className="text-muted-foreground">{order.address}</p> : null}
      <ul className="flex flex-col gap-1">
        {order.lines.map((line) => (
          <li key={line.id}>
            <span className="font-medium">{line.text}</span>
            {line.options ? <span className="block text-xs text-muted-foreground">{line.options}</span> : null}
            {line.notes ? <span className="block text-xs italic text-danger">{line.notes}</span> : null}
          </li>
        ))}
      </ul>
      {order.notes ? <p className="rounded-lg bg-muted px-3 py-2 text-xs italic">{order.notes}</p> : null}
      <p className="flex items-center justify-between gap-2">
        <span className="font-semibold">{order.total}</span>
        <span className={order.toPay ? "text-xs font-medium text-danger" : "text-xs text-muted-foreground"}>{order.toPay ?? w["ordering.board.paid"]}</span>
      </p>
      {fetcher.data && !fetcher.data.ok ? <p className="text-xs text-danger">{fetcher.data.message}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {order.next.map((to) => (
          <fetcher.Form key={to} method="post" className="contents">
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="to" value={to} />
            <input type="hidden" name="delay" value={to === "accepted" ? delay : 0} />
            <Button size="sm" disabled={pending}>
              {w[`ordering.action.${to}` as "ordering.action.accepted"]}
            </Button>
          </fetcher.Form>
        ))}
        {order.status === "new" ? (
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            {w["ordering.board.delay"]}
            <select value={delay} onChange={(event) => setDelay(Number(event.target.value))} className="rounded border border-border bg-card px-1 py-0.5">
              {DELAYS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes === 0 ? "—" : `+${minutes}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <Link to={order.href} className={`${buttonClass("ghost", "sm")} ml-auto`}>
          {w["ordering.board.details"]}
        </Link>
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

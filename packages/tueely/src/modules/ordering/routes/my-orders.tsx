// "Your orders": the orders placed from this browser, found by a cookie,
// with no account needed.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice } from "../../../ui/index.js";
import { guestHashOf, listGuestOrders, whenText } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const guest = await guestHashOf(request);
  const orders = guest ? await listGuestOrders(db, guest) : [];
  const { currency, locale } = site.site;
  const now = Date.now();
  return {
    meta: getPageMeta(context, request, { title: site.t("ordering.mine.title") }),
    title: site.t("ordering.mine.title"),
    none: site.t("ordering.mine.none"),
    view: site.t("ordering.mine.view"),
    catalogHref: site.hasRoute("catalog.index") ? site.href("catalog.index") : "/",
    browse: site.t("ordering.cart.browse"),
    orders: orders.map((order) => ({
      id: order.id,
      code: order.code,
      href: site.href("ordering.order", { token: order.token }),
      when: whenText(site, order.createdAt, now),
      total: formatPrice(order.totalMinor, currency, locale),
      status: site.t(order.status === "completed" ? `ordering.customerStatus.completed.${order.fulfillment}` : `ordering.customerStatus.${order.status}`),
      closed: order.status === "cancelled",
    })),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function MyOrdersPage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{data.title}</h1>
      {data.orders.length === 0 ? (
        <>
          <p className="text-muted-foreground">{data.none}</p>
          <Link to={data.catalogHref} className={`${buttonClass("primary", "md")} self-start`}>
            {data.browse}
          </Link>
        </>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
          {data.orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <span className="flex flex-col">
                <span className="font-semibold text-foreground">{order.code}</span>
                <span className="text-muted-foreground">
                  {order.when} · {order.total}
                </span>
              </span>
              <span className="flex items-center gap-3">
                <Badge tone={order.closed ? "danger" : "neutral"}>{order.status}</Badge>
                <Link to={order.href} className={buttonClass("secondary", "sm")}>
                  {data.view}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

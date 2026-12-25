// "Your orders": the orders placed from this browser, found by a cookie,
// with no account needed.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { Badge, buttonClass, formatPrice, PageHeader } from "../../../ui/index.js";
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
      isLive: order.status !== "cancelled" && order.status !== "completed",
    })),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function MyOrdersPage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader quiet title={data.title} intro={data.none}>
        {data.orders.length === 0 ? (
          <Link to={data.catalogHref} className={`${buttonClass("primary", "lg")} justify-self-start`}>
            {data.browse}
          </Link>
        ) : null}
      </PageHeader>
      {data.orders.length > 0 ? (
        <div className="site-width">
          <ul className="border-t-2 border-foreground">
            {data.orders.map((order) => (
              <li key={order.id} className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1.5 border-b border-border py-5 sm:grid-cols-[9rem_minmax(0,1fr)_auto_auto] sm:gap-x-8">
                {/* The link covers its row. */}
                <Link to={order.href} className="type-number text-2xl leading-tight underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {order.code}
                </Link>
                <span className="text-muted-foreground max-sm:col-start-1 max-sm:row-start-2">{order.when}</span>
                <Badge tone={order.closed ? "danger" : order.isLive ? "primary" : "neutral"} className="max-sm:col-start-1 max-sm:row-start-3">
                  {order.status}
                </Badge>
                <span className="type-figures text-lg font-semibold max-sm:col-start-2 max-sm:row-start-1 sm:min-w-24 sm:text-right">{order.total}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </main>
  );
}

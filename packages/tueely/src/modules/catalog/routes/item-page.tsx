// One item's own page: /item/:item. Its photo, description, choices and
// price, with structured data so search engines show it as a product.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { formatPrice, JsonLd, Price } from "../../../ui/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { orderingExtras } from "../ordering-extras.js";
import { getItemPage, itemStructuredData, tagLabel } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const page = await getItemPage(db, params.item ?? "");
  if (!page) throw new Response(site.t("catalog.notFound"), { status: 404 });
  const showPrices = (await settings.get<boolean>("catalog.showPrices")) ?? true;
  const { item, category, groups } = page;
  const url = new URL(request.url);
  const ordering = await orderingExtras(context, [item]);
  const { currency, locale } = site.site;
  return {
    meta: getPageMeta(context, request, {
      title: item.name,
      ...(item.description ? { description: item.description } : {}),
      ...(item.imageUrl ? { image: item.imageUrl } : {}),
    }),
    structuredData: itemStructuredData(site, siteOrigin(site, url.href), item, { path: url.pathname, showPrices }),
    item,
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      options: group.options.filter((option) => option.isAvailable).map((option) => ({ id: option.id, name: option.name, extra: option.priceMinor !== 0 ? `+${formatPrice(option.priceMinor, currency, locale)}` : null })),
    })),
    back: category && site.hasRoute("catalog.category")
      ? { href: site.href("catalog.category", { category: category.slug ?? category.id }), label: site.t("catalog.back", { title: category.name }) }
      : { href: site.href("catalog.index"), label: site.t("catalog.back", { title: site.t("catalog.title") }) },
    tags: item.tags.map((value) => tagLabel(site.t, value)),
    words: {
      soldOut: site.t("catalog.soldOut"),
      tags: site.t("catalog.tags"),
      wasPrice: item.wasPriceMinor ? site.t("catalog.wasPrice", { price: formatPrice(item.wasPriceMinor, currency, locale) }) : null,
      onlyLeft: item.fewLeft !== null ? site.t("catalog.onlyLeft", { count: item.fewLeft }) : null,
    },
    showPrices,
    currency,
    locale,
    ordering: ordering && item.isOrderable ? ordering : null,
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ItemPage() {
  const data = useLoaderData<typeof loader>();
  const { item, ordering, currency, locale } = data;
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <JsonLd data={data.structuredData} />
      <Link to={data.back.href} className="text-sm text-muted-foreground hover:text-primary">
        ← {data.back.label}
      </Link>
      <article className="mt-6 grid gap-10 md:grid-cols-2">
        {item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="aspect-square w-full rounded-card object-cover" /> : null}
        <div className="flex flex-col gap-4">
          {item.brand ? <p className="text-sm uppercase tracking-wide text-muted-foreground">{item.brand}</p> : null}
          <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{item.name}</h1>
          {data.showPrices ? (
            <p className="flex items-baseline gap-3">
              <Price minor={item.priceMinor} currency={currency} locale={locale} className={`text-2xl font-semibold ${item.wasPriceMinor ? "text-danger" : "text-foreground"}`} />
              {data.words.wasPrice ? <s className="text-muted-foreground">{data.words.wasPrice}</s> : null}
              {item.unitLabel ? <span className="text-sm text-muted-foreground">{item.unitLabel}</span> : null}
            </p>
          ) : null}
          {item.description ? <p className="whitespace-pre-line text-muted-foreground">{item.description}</p> : null}
          {data.tags.length > 0 ? (
            <ul aria-label={data.words.tags} className="flex flex-wrap gap-1.5">
              {data.tags.map((label) => (
                <li key={label} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
                  {label}
                </li>
              ))}
            </ul>
          ) : null}
          {data.groups.length > 0 ? (
            <dl className="flex flex-col gap-2 text-sm">
              {data.groups.map((group) => (
                <div key={group.id}>
                  <dt className="font-medium text-foreground">{group.name}</dt>
                  <dd className="text-muted-foreground">{group.options.map((option) => (option.extra ? `${option.name} (${option.extra})` : option.name)).join(", ")}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {item.isSoldOut ? <p className="w-fit rounded-full bg-muted px-3 py-1 text-sm font-medium text-muted-foreground">{data.words.soldOut}</p> : null}
          {data.words.onlyLeft ? <p className="text-sm font-medium text-danger">{data.words.onlyLeft}</p> : null}
          {ordering && !item.isSoldOut ? (
            <AddToCart
              item={{ id: item.id, name: item.name, priceMinor: item.priceMinor, isSoldOut: item.isSoldOut, groups: ordering.groups[item.id] ?? [] }}
              words={ordering.words}
              currency={currency}
              locale={locale}
              paused={ordering.paused}
              className="self-start"
            />
          ) : null}
        </div>
      </article>
      {ordering ? <CartBar checkoutHref={ordering.checkoutHref} orderHref={ordering.orderHref} words={ordering.words} currency={currency} locale={locale} /> : null}
    </main>
  );
}

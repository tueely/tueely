// One item's own page: /item/:item. Its photo, description, choices and
// price, with structured data so search engines show it as a product.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { BackLink, Badge, formatPrice, JsonLd, Photo, Price } from "../../../ui/index.js";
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
    <main className="site-width pb-[clamp(4rem,8vw,8rem)] pt-8 lg:pt-12">
      <JsonLd data={data.structuredData} />
      <BackLink {...data.back} />
      <article className="mt-6 grid gap-x-14 gap-y-8 lg:grid-cols-[1.15fr_1fr]">
        <Photo priority src={item.imageUrl} alt={item.name} className="aspect-square rounded-photo lg:sticky lg:top-clear lg:self-start" />
        <div className="flex max-w-xl flex-col gap-6 lg:py-4">
          <div>
            {item.brand ? <p className="mb-2 text-muted-foreground">{item.brand}</p> : null}
            <h1 className="display-lg">{item.name}</h1>
          </div>
          {data.showPrices ? (
            <p className="type-figures flex flex-wrap items-baseline gap-x-3">
              <Price minor={item.priceMinor} currency={currency} locale={locale} className={`text-3xl font-bold ${item.wasPriceMinor ? "text-danger" : ""}`} />
              {data.words.wasPrice ? <s className="text-lg text-muted-foreground">{data.words.wasPrice}</s> : null}
              {item.unitLabel ? <span className="text-muted-foreground">{item.unitLabel}</span> : null}
            </p>
          ) : null}
          {item.description ? <p className="whitespace-pre-line text-pretty text-lg leading-relaxed text-muted-foreground">{item.description}</p> : null}
          {data.tags.length > 0 ? (
            <ul aria-label={data.words.tags} className="flex flex-wrap gap-2">
              {data.tags.map((label) => (
                <li key={label}>
                  <Badge className="px-2.5! py-1! text-sm!">{label}</Badge>
                </li>
              ))}
            </ul>
          ) : null}
          {item.isSoldOut ? <p className="w-fit rounded-control bg-ink px-4 py-2 font-bold text-ink-foreground">{data.words.soldOut}</p> : null}
          {data.words.onlyLeft ? <p className="font-bold text-danger">{data.words.onlyLeft}</p> : null}
          {ordering && !item.isSoldOut ? (
            <AddToCart
              item={{ id: item.id, name: item.name, priceMinor: item.priceMinor, isSoldOut: item.isSoldOut, groups: ordering.groups[item.id] ?? [] }}
              words={ordering.words}
              currency={currency}
              locale={locale}
              paused={ordering.paused}
              size="lg"
              className="w-full sm:w-auto sm:self-start sm:px-10!"
            />
          ) : null}
          {data.groups.length > 0 ? (
            <dl className="mt-2 divide-y divide-border border-y border-border">
              {data.groups.map((group) => (
                <div key={group.id} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]">
                  <dt className="font-bold">{group.name}</dt>
                  <dd className="text-muted-foreground">{group.options.map((option) => (option.extra ? `${option.name} (${option.extra})` : option.name)).join(", ")}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </article>
      {ordering ? <CartBar checkoutHref={ordering.checkoutHref} orderHref={ordering.orderHref} words={ordering.words} currency={currency} locale={locale} /> : null}
    </main>
  );
}

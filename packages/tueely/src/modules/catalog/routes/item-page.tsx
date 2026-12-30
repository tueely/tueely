// One item's own page: /item/:item. Its photo, description, choices and
// price, with structured data so search engines show it as a product.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { listFormat, siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely, pageUrl } from "../../../server/index.js";
import { BackLink, Badge, buttonClass, formatPrice, IconExternalLink, JsonLd, PAGE_TOP, Photo, Price, usePageViewer, wholeWords } from "../../../ui/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { itemLayout } from "../layout.js";
import { orderingExtras } from "../ordering-extras.js";
import { getItemPage, itemStructuredData, tagLabel, type Seller } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const page = await getItemPage(db, params.item ?? "");
  if (!page) throw new Response(site.t("catalog.notFound"), { status: 404 });
  const showPrices = (await settings.get<boolean>("catalog.showPrices")) ?? true;
  const { item, category, groups, sellers } = page;
  const url = pageUrl(request);
  const ordering = await orderingExtras(context, [item]);
  const { currency, locale } = site.site;
  const isSoldHere = ordering !== null && item.isOrderable && !item.isSoldOut;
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
      options: group.options.filter((option) => option.isAvailable).map((option) => ({ id: option.id, name: option.name, extra: showPrices && option.priceMinor !== 0 ? `+${formatPrice(option.priceMinor, currency, locale)}` : null })),
    })),
    back: category && site.hasRoute("catalog.category")
      ? { href: site.href("catalog.category", { category: category.slug ?? category.id }), label: site.t("catalog.back", { title: category.name }) }
      : { href: site.href("catalog.index"), label: site.t("catalog.back", { title: site.t("catalog.title") }) },
    tags: item.tags.map((value) => tagLabel(site.t, value)),
    // With an order button of our own, other shops are one line. Without one they're how to get it.
    alsoSoldBy: isSoldHere && sellers.length > 0 ? alsoSoldBy(site.t("catalog.alsoSoldBy"), sellers, locale) : null,
    buyAt: isSoldHere ? [] : sellers.map(({ name, url: href }) => ({ href, label: site.t("catalog.buyAt", { shop: name }) })),
    words: {
      soldOut: site.t("catalog.soldOut"),
      tags: site.t("catalog.tags"),
      wasPrice: item.wasPriceMinor ? site.t("catalog.wasPrice", { price: formatPrice(item.wasPriceMinor, currency, locale) }) : null,
      onlyLeft: item.fewLeft !== null ? site.t("catalog.onlyLeft", { count: item.fewLeft }) : null,
    },
    showPrices,
    showWhole: itemLayout(await settings.get<string>("catalog.layout")) === "cover",
    currency,
    locale,
    ordering: ordering && item.isOrderable ? ordering : null,
  };
}

/** "Also sold by Corner Books and The Long Shelf.", in pieces, so that each shop can be a link. */
function alsoSoldBy(text: string, sellers: readonly Seller[], locale: string): Array<{ text: string; href?: string }> {
  const [before = "", after = ""] = text.split("{shops}");
  const names = listFormat(locale, { type: "conjunction" }).formatToParts(sellers.map((_, index) => String(index)));
  const shops = names.map(({ type, value }) => {
    const seller = type === "element" ? sellers[Number(value)] : undefined;
    return seller ? { text: seller.name, href: seller.url } : { text: value };
  });
  return [{ text: before }, ...shops, { text: after }];
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ItemPage() {
  const data = useLoaderData<typeof loader>();
  const { item, ordering, currency, locale } = data;
  const viewer = usePageViewer();
  const { imageUrl } = item;
  const photo = <Photo priority src={imageUrl} alt={item.name} whole={data.showWhole} className="aspect-square rounded-photo" />;
  const place = "lg:sticky lg:top-clear lg:self-start";
  return (
    <main className="site-width pb-[clamp(4rem,8vw,8rem)] pt-8 lg:pt-12">
      <JsonLd data={data.structuredData} />
      <BackLink {...data.back} />
      <article className={`mt-6 grid gap-x-14 gap-y-8 ${imageUrl ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
        {imageUrl && viewer ? (
          <button type="button" aria-label={`${viewer.label}: ${item.name}`} onClick={() => viewer.open([{ src: imageUrl, alt: item.name, caption: item.name }], 0)} className={`block w-full cursor-zoom-in rounded-photo ${place}`}>
            {photo}
          </button>
        ) : imageUrl ? (
          <div className={place}>{photo}</div>
        ) : null}
        <div className={`flex flex-col gap-6 ${imageUrl ? "max-w-xl lg:py-4" : "max-w-3xl"}`}>
          <div className="[container-type:inline-size]">
            {item.brand ? <p className="mb-2 text-muted-foreground">{item.brand}</p> : null}
            <h1 className={imageUrl ? "display-lg" : "display-xl"} style={wholeWords(item.name)}>
              {item.name}
            </h1>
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
          {data.alsoSoldBy ? (
            <p className="text-muted-foreground">
              {data.alsoSoldBy.map((part, index) =>
                part.href ? (
                  <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline underline-offset-4">
                    {part.text}
                  </a>
                ) : (
                  part.text
                ),
              )}
            </p>
          ) : null}
          {data.buyAt.length > 0 ? (
            <ul className="flex flex-wrap gap-2.5">
              {data.buyAt.map((shop, index) => (
                <li key={shop.href} className="max-sm:w-full">
                  <a href={shop.href} target="_blank" rel="noopener noreferrer" className={`${buttonClass(index === 0 ? "primary" : "secondary", "lg")} max-sm:w-full`}>
                    {shop.label}
                    <IconExternalLink className="size-4.5" />
                  </a>
                </li>
              ))}
            </ul>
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

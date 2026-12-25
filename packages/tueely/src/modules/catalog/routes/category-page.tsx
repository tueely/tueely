// One category's own page, for shops with many products: /catalog/:category.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { ItemCard } from "../item-card.js";
import { itemLayout } from "../layout.js";
import { orderingExtras } from "../ordering-extras.js";
import { getCategoryPage, tagLabel } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [showSoldOut, showPrices, layout] = await Promise.all([settings.get<boolean>("catalog.showSoldOut"), settings.get<boolean>("catalog.showPrices"), settings.get<string>("catalog.layout")]);
  const category = await getCategoryPage(db, params.category ?? "", { includeSoldOut: showSoldOut ?? true });
  if (!category) throw new Response(site.t("catalog.notFound"), { status: 404 });
  const tags = [...new Set(category.items.flatMap((item) => item.tags))];
  return {
    meta: getPageMeta(context, request, {
      title: category.name ?? site.t("catalog.other"),
      ...(category.description ? { description: category.description } : {}),
      ...(category.imageUrl ? { image: category.imageUrl } : {}),
    }),
    category,
    back: { href: site.href("catalog.index"), label: site.t("catalog.back", { title: site.t("catalog.title") }) },
    words: {
      soldOut: site.t("catalog.soldOut"),
      tags: site.t("catalog.tags"),
      wasPrice: site.t("catalog.wasPrice"),
      onlyLeft: site.t("catalog.onlyLeft"),
      empty: site.t("catalog.empty"),
    },
    tagWords: tags.map((value) => [value, tagLabel(site.t, value)] as const),
    itemHrefs: Object.fromEntries(category.items.map((item) => [item.id, site.href("catalog.item", { item: item.slug ?? item.id })])),
    showPrices: showPrices ?? true,
    // A page for a range always shows it by eye.
    layout: itemLayout(layout) === "cover" ? ("cover" as const) : ("card" as const),
    currency: site.site.currency,
    locale: site.site.locale,
    ordering: await orderingExtras(context, category.items),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function CategoryPage() {
  const data = useLoaderData<typeof loader>();
  const { category, ordering, currency, locale } = data;
  const tagWords = new Map(data.tagWords);
  return (
    <main className="pb-[clamp(4rem,8vw,8rem)]">
      <PageHeader title={category.name} intro={category.description} back={data.back} />
      {category.items.length === 0 ? <p className="site-width text-lg text-muted-foreground">{data.words.empty}</p> : null}
      <ul className="site-width grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-8">
        {category.items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            layout={data.layout}
            words={data.words}
            tagWords={tagWords}
            currency={currency}
            locale={locale}
            showPrices={data.showPrices}
            href={data.itemHrefs[item.id] ?? null}
            action={
              ordering && item.isOrderable ? (
                <AddToCart
                  item={{ id: item.id, name: item.name, priceMinor: item.priceMinor, isSoldOut: item.isSoldOut, groups: ordering.groups[item.id] ?? [] }}
                  words={ordering.words}
                  currency={currency}
                  locale={locale}
                  paused={ordering.paused}
                  look="plus"
                />
              ) : null
            }
          />
        ))}
      </ul>
      {ordering ? <CartBar checkoutHref={ordering.checkoutHref} orderHref={ordering.orderHref} words={ordering.words} currency={currency} locale={locale} /> : null}
    </main>
  );
}

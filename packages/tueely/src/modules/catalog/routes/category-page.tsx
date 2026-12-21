// One category's own page, for shops with many products: /catalog/:category.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { ItemCard } from "../item-card.js";
import { orderingExtras } from "../ordering-extras.js";
import { getCategoryPage, tagLabel } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [showSoldOut, showPrices] = await Promise.all([settings.get<boolean>("catalog.showSoldOut"), settings.get<boolean>("catalog.showPrices")]);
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
    currency: site.site.currency,
    locale: site.site.locale,
    ordering: await orderingExtras(context, category.items),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function CategoryPage() {
  const data = useLoaderData<typeof loader>();
  const { category, ordering, currency, locale } = data;
  const tagWords = new Map(data.tagWords);
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link to={data.back.href} className="text-sm text-muted-foreground hover:text-primary">
        ← {data.back.label}
      </Link>
      <header className="mt-3 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{category.name}</h1>
        {category.description ? <p className="mt-3 text-lg text-muted-foreground">{category.description}</p> : null}
      </header>
      {category.items.length === 0 ? <p className="mt-10 text-muted-foreground">{data.words.empty}</p> : null}
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {category.items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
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

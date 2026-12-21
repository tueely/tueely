// Catalog page, with loader and meta. Its data comes only from tueely/catalog/server,
// so a client's own version of this page can get the same data the same way.
import type { ReactNode } from "react";
import { Form, Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { JsonLd } from "../../../ui/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { ItemCard } from "../item-card.js";
import { orderingExtras } from "../ordering-extras.js";
import { catalogStructuredData, catalogTags, filterCatalog, listCatalog, searchCatalog, tagLabel, type CatalogItem } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [showSoldOut, showPrices, sectionNav, searchOn] = await Promise.all([
    settings.get<boolean>("catalog.showSoldOut"),
    settings.get<boolean>("catalog.showPrices"),
    settings.get<boolean>("catalog.sectionNav"),
    settings.get<boolean>("catalog.search"),
  ]);
  const categories = await listCatalog(db, { includeSoldOut: showSoldOut ?? true });

  // ?tag=vegetarian shows only items with that tag. An unknown tag shows everything.
  const url = new URL(request.url);
  const tags = catalogTags(categories);
  const requested = url.searchParams.get("tag");
  const tag = requested !== null && tags.includes(requested) ? requested : null;
  // ?q=… searches, when the search box is on.
  const query = searchOn ? (url.searchParams.get("q") ?? "").trim().slice(0, 80) : "";
  const results = query ? (await searchCatalog(db, query, { limit: 60 })).filter((item) => (showSoldOut ?? true) || !item.isSoldOut) : null;
  const pages = site.hasRoute("catalog.item");
  const shown = tag ? filterCatalog(categories, tag) : categories;

  return {
    meta: getPageMeta(context, request, { title: site.t("catalog.title") }),
    structuredData: catalogStructuredData(site, siteOrigin(site, url.href), categories, {
      path: url.pathname,
      showPrices: showPrices ?? true,
    }),
    locale: site.site.locale,
    currency: site.site.currency,
    showPrices: showPrices ?? true,
    sectionNav: sectionNav ?? false,
    searchOn: searchOn ?? false,
    words: {
      title: site.t("catalog.title"),
      intro: site.t("catalog.intro"),
      other: site.t("catalog.other"),
      soldOut: site.t("catalog.soldOut"),
      empty: site.t("catalog.empty"),
      all: site.t("catalog.all"),
      filter: site.t("catalog.filter"),
      tags: site.t("catalog.tags"),
      categories: site.t("catalog.categories"),
      search: site.t("catalog.search"),
      searchPlaceholder: site.t("catalog.searchPlaceholder"),
      searchNone: site.t("catalog.searchNone", { query }),
      searchResults: site.t("catalog.searchResults", { query }),
      clearSearch: site.t("catalog.clearSearch"),
      wasPrice: site.t("catalog.wasPrice"),
      onlyLeft: site.t("catalog.onlyLeft"),
    },
    tags: tags.map((value) => ({ value, label: tagLabel(site.t, value) })),
    tag,
    query,
    results,
    categories: shown,
    itemHrefs: pages ? itemHrefs(site.href, [...shown.flatMap((category) => category.items), ...(results ?? [])]) : {},
    categoryHrefs: site.hasRoute("catalog.category")
      ? Object.fromEntries(shown.filter((category) => category.id).map((category) => [category.id, site.href("catalog.category", { category: category.slug ?? category.id ?? "" })]))
      : {},
    ordering: await orderingExtras(context, [...shown.flatMap((category) => category.items), ...(results ?? [])]),
  };
}

function itemHrefs(href: (id: string, params?: Readonly<Record<string, string>>) => string, items: readonly CatalogItem[]): Record<string, string> {
  return Object.fromEntries(items.map((item) => [item.id, href("catalog.item", { item: item.slug ?? item.id })]));
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function CatalogPage() {
  const data = useLoaderData<typeof loader>();
  const { words, categories, tags, tag, sectionNav, showPrices, currency, locale, structuredData, ordering } = data;
  const tagWords = new Map(tags.map((entry) => [entry.value, entry.label]));
  // Section ids follow the order on the page, so they're unique whatever the categories are called.
  const sectionId = (index: number) => `section-${index + 1}`;
  const card = (item: CatalogItem) => (
    <ItemCard
      key={item.id}
      item={item}
      words={words}
      tagWords={tagWords}
      currency={currency}
      locale={locale}
      showPrices={showPrices}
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
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <JsonLd data={structuredData} />
      <header className="max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">{words.title}</h1>
        <p className="mt-3 text-lg text-muted-foreground">{words.intro}</p>
      </header>

      {data.searchOn ? (
        <Form method="get" role="search" className="mt-8 flex max-w-xl gap-2">
          <label className="sr-only" htmlFor="catalog-search">
            {words.search}
          </label>
          <input
            id="catalog-search"
            type="search"
            name="q"
            defaultValue={data.query}
            placeholder={words.searchPlaceholder}
            className="w-full rounded-lg border border-border bg-card px-4 py-2 text-foreground shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            {words.search}
          </button>
        </Form>
      ) : null}

      {data.results ? (
        <section className="mt-10" aria-labelledby="search-title">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="search-title" className="font-display text-2xl font-semibold text-foreground">
              {data.results.length > 0 ? words.searchResults : words.searchNone}
            </h2>
            <Link to={{ search: "" }} className="text-sm text-primary underline-offset-4 hover:underline">
              {words.clearSearch}
            </Link>
          </div>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.results.map(card)}</ul>
        </section>
      ) : (
        <>
          {tags.length > 0 ? (
            <nav aria-label={words.filter} className="mt-8">
              <ul className="flex flex-wrap gap-2">
                <li>
                  <TagLink tag={null} active={tag === null}>
                    {words.all}
                  </TagLink>
                </li>
                {tags.map((entry) => (
                  <li key={entry.value}>
                    <TagLink tag={entry.value} active={tag === entry.value}>
                      {entry.label}
                    </TagLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {sectionNav && categories.length > 1 ? (
            <nav aria-label={words.categories} className="sticky top-0 z-10 -mx-6 mt-8 border-b border-border bg-background/95 px-6 backdrop-blur">
              <ul className="flex gap-6 overflow-x-auto py-3 text-sm font-medium">
                {categories.map((category, index) => (
                  <li key={category.id ?? "other"} className="shrink-0">
                    <a href={`#${sectionId(index)}`} className="text-muted-foreground transition-colors hover:text-primary">
                      {category.name ?? words.other}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {categories.length === 0 ? <p className="mt-12 text-muted-foreground">{words.empty}</p> : null}

          {categories.map((category, index) => {
            const categoryHref = category.id ? data.categoryHrefs[category.id] : undefined;
            return (
              <section key={category.id ?? "other"} id={sectionId(index)} className="mt-14 scroll-mt-20" aria-labelledby={`${sectionId(index)}-title`}>
                <h2 id={`${sectionId(index)}-title`} className="font-display text-2xl font-semibold text-foreground">
                  {categoryHref ? (
                    <Link to={categoryHref} className="hover:text-primary">
                      {category.name ?? words.other}
                    </Link>
                  ) : (
                    (category.name ?? words.other)
                  )}
                </h2>
                {category.description ? <p className="mt-1 text-muted-foreground">{category.description}</p> : null}
                <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{category.items.map(card)}</ul>
              </section>
            );
          })}
        </>
      )}

      {ordering ? <CartBar checkoutHref={ordering.checkoutHref} orderHref={ordering.orderHref} words={ordering.words} currency={currency} locale={locale} /> : null}
    </main>
  );
}

/** A filter link. It keeps the page where it is, so picking a tag doesn't jump back to the top. */
function TagLink({ tag, active, children }: { tag: string | null; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={{ search: tag ? `?tag=${encodeURIComponent(tag)}` : "" }}
      preventScrollReset
      aria-current={active ? "page" : undefined}
      className={`inline-block rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-primary"
      }`}
    >
      {children}
    </Link>
  );
}

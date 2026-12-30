// Catalog page, with loader and meta. Its data comes only from tueely/catalog/server,
// so a client's own version of this page can get the same data the same way.
import type { ReactNode } from "react";
import { Form, Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { searchable, siteOrigin } from "../../../core/index.js";
import { getPageMeta, getTueely, pageUrl } from "../../../server/index.js";
import { Button, IconSearch, Input, JsonLd, PageHeader, PAGE_TOP, SectionTabs } from "../../../ui/index.js";
import { AddToCart, CartBar } from "../../ordering/ui.js";
import { ItemCard } from "../item-card.js";
import { hasLead, itemLayout, type ItemLayout } from "../layout.js";
import { orderingExtras } from "../ordering-extras.js";
import { catalogStructuredData, catalogTags, filterCatalog, listCatalog, searchCatalog, tagLabel, type CatalogItem } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [showSoldOut, showPrices, sectionNav, searchOn, layout] = await Promise.all([
    settings.get<boolean>("catalog.showSoldOut"),
    settings.get<boolean>("catalog.showPrices"),
    settings.get<boolean>("catalog.sectionNav"),
    settings.get<boolean>("catalog.search"),
    settings.get<string>("catalog.layout"),
  ]);
  const categories = await listCatalog(db, { includeSoldOut: showSoldOut ?? true });

  // ?tag=vegetarian shows only items with that tag. An unknown tag shows everything.
  const url = pageUrl(request);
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
    layout: itemLayout(layout),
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

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function CatalogPage() {
  const data = useLoaderData<typeof loader>();
  const { words, categories, tags, tag, sectionNav, showPrices, currency, locale, structuredData, ordering, layout } = data;
  const tagWords = new Map(tags.map((entry) => [entry.value, entry.label]));
  // Section ids follow the order on the page, so they're unique whatever the categories are called.
  const sectionId = (index: number) => `section-${index + 1}`;
  const hasTabs = !data.results && sectionNav && categories.length > 1;
  const grid = "grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-8";
  const rows = "grid gap-x-14 lg:grid-cols-2 [&>li:first-child]:border-t";
  // Both columns start with a line, unless one item goes across them.
  const list = (items: readonly CatalogItem[], leads: boolean) => (
    <ul className={layout === "row" ? `${rows} ${leads ? "" : "lg:[&>li:nth-child(2)]:border-t"}` : grid}>{items.map((item, place) => card(item, leads && place === 0 ? "lead" : layout))}</ul>
  );
  const card = (item: CatalogItem, layout: ItemLayout) => (
    <ItemCard
      key={item.id}
      item={item}
      layout={layout}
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
            look="plus"
          />
        ) : null
      }
    />
  );

  return (
    <main className="pb-[clamp(4rem,8vw,8rem)]">
      <JsonLd data={structuredData} />
      <PageHeader title={words.title} intro={words.intro} flush={hasTabs}>
        {data.searchOn ? (
          <Form method="get" role="search" className="flex max-w-md gap-2">
            <label className="sr-only" htmlFor="catalog-search">
              {words.search}
            </label>
            <Input id="catalog-search" type="search" name="q" defaultValue={data.query} placeholder={words.searchPlaceholder} />
            <Button aria-label={words.search}>
              <IconSearch />
            </Button>
          </Form>
        ) : null}
      </PageHeader>

      {data.results ? (
        <section className="site-width" aria-labelledby="search-title">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3 border-t border-border pt-8">
            <h2 id="search-title" className="display-sm">
              {data.results.length > 0 ? words.searchResults : words.searchNone}
            </h2>
            <Link to={{ search: "" }} className="tap-box font-semibold underline underline-offset-4">
              {words.clearSearch}
            </Link>
          </div>
          {list(data.results, false)}
        </section>
      ) : (
        <>
          {hasTabs ? (
            <SectionTabs label={words.categories} tabs={categories.map((category, index) => ({ id: sectionId(index), label: category.name ?? words.other }))} />
          ) : null}

          {tags.length > 0 ? (
            <nav aria-label={words.filter} className={`site-width ${sectionNav ? "pt-6" : ""}`}>
              <ul className="flex flex-wrap items-center gap-2">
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

          {categories.length === 0 ? <p className="site-width pt-8 text-lg text-muted-foreground">{words.empty}</p> : null}

          {categories.map((category, index) => {
            const categoryHref = category.id ? data.categoryHrefs[category.id] : undefined;
            const name = category.name ?? words.other;
            // One category that's called what the page is called doesn't say it again.
            const isSaid = categories.length === 1 && !category.description && searchable(name.trim()) === searchable(words.title.trim());
            return (
              <section key={category.id ?? "other"} id={sectionId(index)} className={`site-width scroll-mt-4 ${isSaid ? "pt-2" : "pt-14 lg:pt-20"}`} aria-labelledby={`${sectionId(index)}-title`}>
                <div className={isSaid ? "sr-only" : "mb-6 lg:mb-8"}>
                  <h2 id={`${sectionId(index)}-title`} className="display-md">
                    {categoryHref && !isSaid ? (
                      <Link to={categoryHref} className="decoration-primary decoration-[0.12em] underline-offset-[0.14em] hover:underline">
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </h2>
                  {category.description ? <p className="mt-2 max-w-2xl text-lg leading-relaxed text-muted-foreground">{category.description}</p> : null}
                </div>
                {list(category.items, layout === "row" && hasLead(category.items))}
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
      className={`block rounded-control border px-3.5 py-1.5 text-sm font-semibold transition-colors ${active ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"}`}
    >
      {children}
    </Link>
  );
}

// Everything the business does, under its headings, as a price list or as
// cards, and what's on which day when there are times. A long page has a bar
// to go to a part of it.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { slugify } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PageHeader, PAGE_TOP, SectionHeading, SectionTabs } from "../../../ui/index.js";
import { listServiceGroups, listServices, serviceView, underHeadings, weekOf } from "../server.js";
import { ServiceList, WeekBoard, type ServiceLayout } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [services, groups, layout, showWeek] = await Promise.all([listServices(db), listServiceGroups(db), settings.get<ServiceLayout>("services.layout"), settings.get<boolean>("services.showWeek")]);
  const lists = underHeadings(services, groups);
  // The times of one are beside it already.
  const week = showWeek !== false && services.filter((service) => service.times.some((time) => time.days.length > 0)).length > 1 ? weekOf(site, services) : null;
  // Each list's address on the page is its name, "#colour", unless another has it.
  const taken = new Set(["week"]);
  const address = (name: string, id: string) => {
    const slug = slugify(name);
    if (!slug || taken.has(slug)) return `list-${id}`;
    taken.add(slug);
    return slug;
  };
  return {
    meta: getPageMeta(context, request, { title: site.t("services.title"), description: site.t("services.intro") }),
    title: site.t("services.title"),
    intro: site.t("services.intro"),
    empty: site.t("services.empty"),
    layout: layout ?? "list",
    lists: lists.map(({ group, services: list }) => {
      // One list under no heading needs none.
      const name = group?.name ?? (lists.length > 1 ? site.t("services.other") : null);
      const description = group?.description ?? "";
      const [only] = list.length === 1 ? list : [];
      return { id: address(name ?? "", group?.id ?? "none"), name, description, isSaid: !description && only?.name === name, services: list.map((service) => serviceView(site, service)) };
    }),
    week,
    tabs: { label: site.t("services.tabs"), week: site.t("services.week.title") },
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ServicesPage() {
  const { title, intro, empty, layout, lists, week, tabs: words } = useLoaderData<typeof loader>();
  const tabs = [...lists.map((list) => ({ id: list.id, label: list.name ?? title })), ...(week ? [{ id: "week", label: words.week }] : [])];
  const isLong = lists.length > 2;
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={title} intro={intro} flush={isLong} />
      {lists.length === 0 ? <p className="site-width text-lg text-muted-foreground">{empty}</p> : null}
      {isLong ? <SectionTabs label={words.label} tabs={tabs} /> : null}
      <div className={`site-width grid gap-y-20 lg:gap-y-28 ${isLong ? "pt-12 lg:pt-16" : "lg:pt-6"}`}>
        {lists.map((list) => (
          <ServiceList key={list.id} {...list} layout={layout} />
        ))}
      </div>
      {week ? (
        <section id="week" aria-labelledby="week-title" className="site-width mt-20 scroll-mt-24 lg:mt-28">
          <SectionHeading title={<span id="week-title">{week.title}</span>} />
          <WeekBoard week={week} />
        </section>
      ) : null}
    </main>
  );
}

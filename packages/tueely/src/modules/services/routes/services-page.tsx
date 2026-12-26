// Everything the business does, under its headings, like a price list.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { buttonClass, PageHeader, Photo } from "../../../ui/index.js";
import { listServiceGroups, listServices, serviceAction, serviceDuration, servicePrice, underHeadings } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const [services, groups] = await Promise.all([listServices(db), listServiceGroups(db)]);
  const lists = underHeadings(services, groups);
  return {
    meta: getPageMeta(context, request, { title: site.t("services.title"), description: site.t("services.intro") }),
    title: site.t("services.title"),
    intro: site.t("services.intro"),
    empty: site.t("services.empty"),
    lists: lists.map(({ group, services: list }) => {
      const pictured = list.find((service) => service.imageUrl);
      return {
        id: group?.id ?? "none",
        // One list under no heading needs none.
        name: group?.name ?? (lists.length > 1 ? site.t("services.other") : null),
        description: group?.description ?? "",
        photo: pictured?.imageUrl ? { src: pictured.imageUrl, alt: pictured.imageAlt } : null,
        services: list.map((service) => ({
          id: service.id,
          href: site.href("services.item", { service: service.slug }),
          name: service.name,
          summary: service.summary,
          price: servicePrice(site, service),
          duration: serviceDuration(site, service.durationMinutes),
          action: serviceAction(site, service),
        })),
      };
    }),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ServicesPage() {
  const { title, intro, empty, lists } = useLoaderData<typeof loader>();
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={title} intro={intro} />
      {lists.length === 0 ? <p className="site-width text-lg text-muted-foreground">{empty}</p> : null}
      <div className="site-width grid gap-y-16 lg:gap-y-24">
        {lists.map((list) => (
          <section key={list.id} aria-labelledby={list.name ? `services-${list.id}` : undefined} className={`grid items-start gap-x-16 gap-y-8 ${list.name || list.photo ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]" : ""}`}>
            {list.name || list.photo ? (
              <div className="grid gap-6 lg:sticky lg:top-clear">
                {list.name ? (
                  <div>
                    <h2 id={`services-${list.id}`} className="display-lg">
                      {list.name}
                    </h2>
                    {list.description ? <p className="mt-3 max-w-md text-lg leading-relaxed text-muted-foreground">{list.description}</p> : null}
                  </div>
                ) : null}
                {list.photo ? <Photo src={list.photo.src} alt={list.photo.alt} className="aspect-[4/3] rounded-photo" /> : null}
              </div>
            ) : null}
            <ul className="border-t-2 border-foreground">
              {list.services.map((service) => (
                <li key={service.id} className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-8 gap-y-3 border-b border-border py-6">
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold leading-snug">
                      <Link to={service.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                        {service.name}
                      </Link>
                    </h3>
                    {service.summary ? <p className="mt-1.5 max-w-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
                  </div>
                  <div className="text-right">
                    <p className="type-figures text-lg font-bold leading-7">{service.price}</p>
                    {service.duration ? <p className="type-figures text-muted-foreground">{service.duration}</p> : null}
                  </div>
                  {service.action ? (
                    <Link to={service.action.href} className={`${buttonClass("secondary", "sm")} relative z-10 justify-self-start`}>
                      {service.action.label}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

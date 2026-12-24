// One service's own page: what it is, what it costs, and the way to have it.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { BackLink, buttonClass, JsonLd, Markdown, Photo } from "../../../ui/index.js";
import { getServicePage, listServices, serviceAction, serviceDuration, servicePrice, serviceStructuredData } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const service = await getServicePage(db, params.service ?? "");
  if (!service) throw new Response(site.t("services.notFound"), { status: 404 });
  const all = await listServices(db);
  // Its neighbours first: whoever's looking at one often wants another like it.
  const others = [...all.filter((entry) => entry.groupId === service.groupId), ...all.filter((entry) => entry.groupId !== service.groupId)].filter((entry) => entry.id !== service.id).slice(0, 3);
  const duration = serviceDuration(site, service.durationMinutes);
  return {
    meta: getPageMeta(context, request, {
      title: service.name,
      ...(service.summary ? { description: service.summary } : {}),
      ...(service.imageUrl ? { image: service.imageUrl } : {}),
    }),
    structuredData: serviceStructuredData(site, siteOrigin(site, request.url), service),
    service: { ...service, body: withoutLinks(service.body, site.isOff) },
    facts: [{ label: site.t("services.costs"), value: servicePrice(site, service) }, ...(duration ? [{ label: site.t("services.takes"), value: duration }] : [])],
    action: serviceAction(site, service),
    back: { href: site.href("services.index"), label: site.t("services.back") },
    more: site.t("services.more"),
    others: others.map((entry) => ({ id: entry.id, name: entry.name, price: servicePrice(site, entry), imageUrl: entry.imageUrl, href: site.href("services.item", { service: entry.slug }) })),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ServicePage() {
  const { service, structuredData, facts, action, back, more, others } = useLoaderData<typeof loader>();
  return (
    <main className="site-width pb-20 pt-8 lg:pb-28 lg:pt-12">
      <JsonLd data={structuredData} />
      <BackLink {...back} />
      <article className={`mt-6 grid gap-x-16 gap-y-8 ${service.imageUrl ? "lg:grid-cols-[1.1fr_1fr]" : "max-w-3xl"}`}>
        {service.imageUrl ? <Photo priority src={service.imageUrl} alt={service.imageAlt} className="aspect-[4/5] rounded-photo max-lg:aspect-[4/3] lg:sticky lg:top-clear lg:self-start" /> : null}
        <div className="flex max-w-xl flex-col gap-7 lg:py-4">
          <h1 className="display-lg">{service.name}</h1>
          {service.summary ? <p className="text-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
          <dl className="flex flex-wrap gap-x-12 gap-y-4 border-y-2 border-foreground py-5">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-sm font-semibold text-muted-foreground">{fact.label}</dt>
                <dd className="type-figures mt-0.5 text-2xl font-bold">{fact.value}</dd>
              </div>
            ))}
          </dl>
          {action ? (
            <Link to={action.href} className={`${buttonClass("primary", "lg")} w-fit`}>
              {action.label}
            </Link>
          ) : null}
          {service.body ? <Markdown text={service.body} /> : null}
        </div>
      </article>
      {others.length > 0 ? (
        <section className="mt-20 lg:mt-28">
          <h2 className="display-md mb-6">{more}</h2>
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-3">
            {others.map((other) => (
              <li key={other.id} className="group relative">
                {other.imageUrl ? <Photo src={other.imageUrl} alt="" className="mb-4 aspect-[4/3] rounded-photo" /> : null}
                <h3 className="text-lg font-bold leading-snug">
                  <Link to={other.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                    {other.name}
                  </Link>
                </h3>
                <p className="type-figures mt-0.5 text-muted-foreground">{other.price}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

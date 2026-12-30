// One service's own page: what it is, who it's for, when, what it costs,
// and the way to have it.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { shareView, siteOrigin, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely, visitorPicture } from "../../../server/index.js";
import { BackLink, buttonClass, JsonLd, Markdown, PAGE_TOP, Photo, PictureButton, ShareButton, SiteLink, wholeWords } from "../../../ui/index.js";
import { amountText, getServicePage, listServices, servicePicture, serviceStructuredData, serviceView } from "../server.js";
import { RoomLeft, type TimeView } from "../ui.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const service = await getServicePage(db, params.service ?? "");
  if (!service) throw new Response(site.t("services.notFound"), { status: 404 });
  const all = await listServices(db);
  // Its neighbours first: whoever's looking at one often wants another like it.
  const others = [...all.filter((entry) => entry.groupId === service.groupId), ...all.filter((entry) => entry.groupId !== service.groupId)].filter((entry) => entry.id !== service.id).slice(0, 3);
  const view = serviceView(site, service);
  return {
    meta: getPageMeta(context, request, {
      title: service.name,
      ...(service.summary ? { description: service.summary } : {}),
      ...(service.imageUrl ? { image: service.imageUrl } : {}),
    }),
    structuredData: serviceStructuredData(site, siteOrigin(site, request.url), service),
    service: view,
    body: withoutLinks(service.body, site.isOff),
    facts: [
      { label: site.t("services.costs"), value: view.price },
      { label: site.t("services.who"), value: view.audience },
      { label: site.t("services.takes"), value: view.duration },
      { label: site.t("services.dates"), value: view.dates },
    ].filter((fact) => fact.value),
    prices: service.prices.map((price) => ({ id: price.id, label: price.label, price: amountText(site, price.minor, price.unit) })),
    priceNote: service.priceNote,
    words: { times: site.t("services.times"), prices: site.t("services.prices"), more: site.t("services.more") },
    share: shareView(site, siteOrigin(site, request.url), { path: view.href, title: service.name, text: service.summary || service.name }),
    picture: await visitorPicture(context, request, servicePicture(site, { ...service, body: withoutLinks(service.body, site.isOff) })),
    back: { href: site.href("services.index"), label: site.t("services.back") },
    others: others.map((entry) => serviceView(site, entry)),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function ServicePage() {
  const { service, body, structuredData, facts, prices, priceNote, back, words, others, share, picture } = useLoaderData<typeof loader>();
  const { photo, times, status, action, visit } = service;
  return (
    <main className="site-width pb-20 pt-8 lg:pb-28 lg:pt-12">
      <JsonLd data={structuredData} />
      <BackLink {...back} />
      <article className={`mt-6 grid gap-x-16 gap-y-8 ${photo ? "lg:grid-cols-[1.1fr_1fr]" : "max-w-3xl"}`}>
        {photo ? <Photo priority src={photo.src} alt={photo.alt} className="aspect-[4/5] rounded-photo max-lg:aspect-[4/3] lg:sticky lg:top-clear lg:self-start" /> : null}
        <div className="flex max-w-xl flex-col gap-7 lg:py-4">
          <div className="[container-type:inline-size]">
            <h1 className="display-lg" style={wholeWords(service.name)}>
              {service.name}
            </h1>
          </div>
          {service.summary ? <p className="text-xl leading-relaxed text-muted-foreground">{service.summary}</p> : null}
          <div className="border-y-2 border-foreground">
            <dl className="flex flex-wrap gap-x-12 gap-y-4 py-5">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-sm font-semibold text-muted-foreground">{fact.label}</dt>
                  <dd className="type-figures mt-0.5 text-2xl font-bold leading-snug">{fact.value}</dd>
                </div>
              ))}
            </dl>
            {times.length > 0 ? <Times title={words.times} times={times} /> : null}
            {prices.length > 0 || priceNote ? (
              <div className="border-t border-border py-4">
                {prices.length > 0 ? (
                  <>
                    <h2 className="text-sm font-semibold text-muted-foreground">{words.prices}</h2>
                    <dl className="mt-1.5 grid gap-1.5">
                      {prices.map((price) => (
                        <div key={price.id} className="flex items-baseline justify-between gap-6">
                          <dt className="min-w-0">{price.label}</dt>
                          <dd className="type-figures shrink-0 font-bold">{price.price}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                ) : null}
                {priceNote ? <p className={`leading-relaxed text-muted-foreground ${prices.length > 0 ? "mt-3" : ""}`}>{priceNote}</p> : null}
              </div>
            ) : null}
          </div>
          {action || status ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              {action ? (
                <div className="flex flex-wrap gap-3">
                  <SiteLink href={action.href} className={buttonClass("primary", "lg")}>
                    {action.label}
                  </SiteLink>
                  {visit ? (
                    <SiteLink href={visit.href} className={buttonClass("secondary", "lg")}>
                      {visit.label}
                    </SiteLink>
                  ) : null}
                </div>
              ) : null}
              {status ? <RoomLeft status={status} className="text-base!" /> : null}
            </div>
          ) : null}
          {body ? <Markdown text={body} /> : null}
          <div className="flex flex-wrap gap-2.5">
            <ShareButton share={share} />
            <PictureButton picture={picture} />
          </div>
        </div>
      </article>
      {others.length > 0 ? (
        <section className="mt-20 lg:mt-28">
          <h2 className="display-md mb-6">{words.more}</h2>
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-3">
            {others.map((other) => (
              <li key={other.id} className="group relative">
                {others.some((entry) => entry.photo) ? <Photo src={other.photo?.src} alt="" name={other.name} cover className="mb-4 aspect-[4/3] rounded-photo" /> : null}
                <h3 className="text-lg font-bold leading-snug">
                  <Link to={other.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                    {other.name}
                  </Link>
                </h3>
                <p className="mt-0.5 flex flex-wrap justify-between gap-x-5 text-muted-foreground">
                  {other.audience ? <span>{other.audience}</span> : null}
                  <span className="type-figures">{other.price}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

/** The days on the left, the hours on the right, and what each time is under its days. Several on the same days are under them. */
function Times({ title, times }: { readonly title: string; readonly times: readonly TimeView[] }) {
  return (
    <div className="border-t border-border py-4">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <ul className={`mt-1.5 grid ${times.some((time) => time.each.length > 0) ? "gap-5" : "gap-2.5"}`}>
        {times.map((time) => (
          <li key={time.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6">
            <span className="text-lg font-bold leading-snug">{time.days || time.note}</span>
            {time.time && time.each.length === 0 ? <span className="type-figures text-lg font-bold">{time.time}</span> : null}
            {time.days && time.note ? <span className="col-span-full text-muted-foreground">{time.note}</span> : null}
            {time.each.length > 0 ? (
              <ul className="col-span-full mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
                {time.each.map((each) => (
                  <li key={each} className="type-figures">
                    {each}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

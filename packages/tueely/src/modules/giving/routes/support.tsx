// How to support the business: choose an amount, see what it's for, and the
// other ways to give or to help.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { IconChevronRight, Markdown, PageHeader, PAGE_TOP, Photo, SiteLink } from "../../../ui/index.js";
import { getPlan, givingView, helpLinks } from "../server.js";
import { GivingPicker, Goals, WayList } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const plan = await getPlan(db);
  const giving = givingView(site, plan);
  const helps = helpLinks(site, plan);
  const isEmpty = !plan.body && [giving.pay, giving.ways, giving.goals, helps].every((list) => list.length === 0);
  const nothing = isEmpty ? site.t("giving.empty") : null;
  const intro = plan.intro || nothing || site.t("giving.intro", { site: site.site.name });
  return {
    meta: getPageMeta(context, request, { title: site.t("giving.title"), description: intro, ...(plan.imageUrl ? { image: plan.imageUrl } : {}) }),
    intro,
    photo: plan.imageUrl ? { src: plan.imageUrl, alt: plan.imageAlt } : null,
    giving,
    body: withoutLinks(plan.body, site.isOff),
    helps,
    note: withoutLinks(plan.note, site.isOff),
    empty: plan.intro ? nothing : null,
    words: { title: site.t("giving.title"), body: site.t("giving.bodyTitle"), goals: site.t("giving.goalsTitle"), ways: site.t("giving.waysTitle"), onlyWays: site.t("giving.onlyWaysTitle"), helps: site.t("giving.helpsTitle") },
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function SupportPage() {
  const { intro, photo, giving, body, helps, note, empty, words: w } = useLoaderData<typeof loader>();
  const { amounts, goals } = giving;
  // With amounts to choose from, the payment pages are where they go. Without any, they're ways to give like the others.
  const picks = amounts.length > 0 && giving.pay.length > 0;
  const ways = picks ? giving.ways : [...giving.pay, ...giving.ways];
  const halves = "gap-x-[clamp(2rem,6vw,6rem)]";
  return (
    <main>
      <PageHeader title={w.title} intro={intro} flush={picks} />
      {empty ? (
        <div className="site-width">
          <p className="border-t border-border pb-24 pt-10 text-lg">{empty}</p>
        </div>
      ) : null}
      {picks ? (
        <section className="bg-primary-soft">
          <div className={`site-width grid ${halves} ${photo ? "lg:grid-cols-2" : ""}`}>
            <GivingPicker giving={giving} className="self-center py-12 lg:py-20" />
            {photo ? <Photo priority src={photo.src} alt={photo.alt} className="max-lg:mx-[calc(-1*clamp(1.25rem,4vw,3.5rem))] max-lg:aspect-[3/2] lg:my-10 lg:min-h-[30rem] lg:rounded-photo" /> : null}
          </div>
        </section>
      ) : photo ? (
        <div className="site-width">
          <Photo priority src={photo.src} alt={photo.alt} className="aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:aspect-[21/9]" />
        </div>
      ) : null}
      {goals.length > 0 ? (
        <section aria-labelledby="goals" className="site-width section-pad">
          <h2 id="goals" className={goals.length === 1 ? "sr-only" : "display-lg mb-10 lg:mb-12"}>
            {w.goals}
          </h2>
          <Goals goals={goals} />
        </section>
      ) : null}
      {ways.length > 0 ? (
        <section aria-labelledby="ways" className={`section-pad ${goals.length > 0 ? "bg-muted" : ""}`}>
          <div className="site-width">
            <h2 id="ways" className="display-lg mb-10 lg:mb-12">
              {picks ? w.ways : w.onlyWays}
            </h2>
            <WayList ways={ways} words={giving.words} />
          </div>
        </section>
      ) : null}
      {body ? (
        <section aria-labelledby="body" className={`site-width section-pad grid gap-y-6 ${halves} lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]`}>
          <h2 id="body" className="display-lg">
            {w.body}
          </h2>
          <Markdown text={body} className="max-w-[44rem]" />
        </section>
      ) : null}
      {helps.length > 0 ? (
        <section aria-labelledby="helps" className="section-pad tone-ink">
          <div className="site-width">
            <h2 id="helps" className="display-lg mb-10 lg:mb-12">
              {w.helps}
            </h2>
            <ul className={`grid gap-x-10 gap-y-10 sm:grid-cols-2 ${helps.length % 3 === 0 ? "lg:grid-cols-3" : helps.length % 4 === 0 ? "lg:grid-cols-4" : ""}`}>
              {helps.map((help) => (
                <li key={help.id} className="group relative border-t-2 border-foreground pt-5">
                  <h3 className="text-xl font-bold leading-snug">
                    {help.href ? (
                      <SiteLink href={help.href} className="flex items-start justify-between gap-4 underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                        {help.title}
                        <IconChevronRight className="mt-1 size-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </SiteLink>
                    ) : (
                      help.title
                    )}
                  </h3>
                  {help.text ? <p className="mt-2 leading-relaxed text-muted-foreground">{help.text}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
      {note ? (
        <div className="site-width py-10 lg:py-12">
          <Markdown text={note} className="max-w-3xl text-[0.9375rem]! text-muted-foreground" />
        </div>
      ) : null}
    </main>
  );
}

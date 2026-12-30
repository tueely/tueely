// Someone's own card, at a secret address: how full it is, and the code to
// show at the counter. It looks again whenever they come back to it, so a
// stamp shows up while they're still standing there.
import { useEffect } from "react";
import { data, Link, useLoaderData, useRevalidator, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { getCard, keepCard, keptCard, listCardEvents, loyaltyPlan, planWords } from "../server.js";
import { PunchCard } from "../ui.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const { t } = site;
  const [card, plan] = await Promise.all([getCard(db, { token: params.token ?? "" }), loyaltyPlan(db, site)]);
  if (!card) throw new Response(t("loyalty.card.missing"), { status: 404 });
  const events = await listCardEvents(db, card.id);
  const when = dateFormat(site.site.locale, { dateStyle: "long", timeZone: site.site.timezone });
  const stamps = Math.min(card.stamps, plan.stamps);
  const left = plan.stamps - stamps;
  const title = t("loyalty.cardFor", { name: card.name });
  const body = {
    meta: getPageMeta(context, request, { title }),
    title,
    site: site.site.name,
    code: card.code,
    stamps,
    total: plan.stamps,
    progress: t("loyalty.progress", { count: stamps, total: plan.stamps }),
    left: left === 1 ? t("loyalty.card.leftOne") : t("loyalty.card.left", { count: left }),
    ready: card.rewards === 0 ? null : card.rewards === 1 ? t("loyalty.card.ready", { reward: plan.reward }) : t("loyalty.card.readyMany", { count: card.rewards }),
    plan: planWords(site, plan),
    events: events.map((event) => ({ id: event.id, text: event.kind === "reward" ? t("loyalty.card.used") : event.amount === 1 ? t("loyalty.card.stamped") : t("loyalty.card.stampedMany", { count: event.amount }), when: when.format(new Date(event.createdAt)) })),
    another: `${site.href("loyalty.join")}?new`,
    words: { use: t("loyalty.card.use"), show: t("loyalty.card.show"), keep: t("loyalty.card.keep"), history: t("loyalty.card.history"), none: t("loyalty.card.none"), other: t("loyalty.card.other"), otherAction: t("loyalty.card.otherAction") },
  };
  return keptCard(request) === card.token ? data(body) : data(body, { headers: { "Set-Cookie": keepCard(request, card.token) } });
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function CardPage() {
  const { title, site, code, stamps, total, progress, left, ready, plan, events, another, words: w } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void revalidate();
    };
    const timer = setInterval(look, 15_000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [revalidate]);
  return (
    <main className="site-width grid items-start gap-x-16 gap-y-12 pb-24 pt-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-32 lg:pt-16">
      <div>
        <PunchCard name={site} stamps={stamps} total={total} label={progress}>
          <span className="block text-sm">{plan.next}</span>
          <span className="block text-lg font-bold first-letter:uppercase">{plan.reward}</span>
        </PunchCard>
        <div className="tone-ink mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-card px-6 py-5 sm:px-8 sm:py-6">
          <p className="max-w-[16ch] font-semibold leading-snug">{w.show}</p>
          <p className="display-lg tracking-[0.12em]" aria-label={`${plan.code}: ${[...code].join(" ")}`}>
            {code.slice(0, 3)} {code.slice(3)}
          </p>
        </div>
      </div>
      <div>
        <h1 className="text-lg font-semibold text-muted-foreground">{title}</h1>
        <p className="display-xl mt-2" aria-live="polite">
          {ready ?? left}
        </p>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">{ready ? w.use : plan.rule}</p>
        <h2 className="mt-12 text-lg font-bold">{w.history}</h2>
        {events.length === 0 ? <p className="mt-2 text-muted-foreground">{w.none}</p> : null}
        <ul className="mt-3 border-t-2 border-foreground empty:hidden">
          {events.map((event) => (
            <li key={event.id} className="flex justify-between gap-6 border-b border-border py-3">
              <span className="font-semibold">{event.text}</span>
              <span className="text-muted-foreground">{event.when}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">
          {w.keep}{" "}
          <span className="whitespace-nowrap">
            {w.other}{" "}
            <Link to={another} className="tap-box font-semibold text-foreground underline underline-offset-4">
              {w.otherAction}
            </Link>
          </span>
        </p>
      </div>
    </main>
  );
}

// What's live this week, and where to join: see week.ts.
import { useEffect } from "react";
import { useLoaderData, useRevalidator, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsFor } from "../../../admin/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { buttonClass, IconExternalLink, PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { WEEK_WORDS, WholeWeek } from "../week-ui.js";
import { readWeek } from "../week.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const week = await readWeek(db, site);
  const isEmpty = week.sessions.length === 0 && week.breaks.length === 0 && week.live.length === 0;
  return {
    meta: [...getPageMeta(context, request, { title: site.t("channels.live.title"), description: site.t("channels.live.intro") }), ...(isEmpty ? [{ name: "robots", content: "noindex, follow" }] : [])],
    title: site.t("channels.live.title"),
    intro: site.t(isEmpty ? "channels.live.none" : "channels.live.intro"),
    isEmpty,
    week,
    words: wordsFor(site.t, WEEK_WORDS),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

/** How often the page looks whether it has begun, for whoever waits on it. */
const LOOKS = 60_000;

export default function LivePage() {
  const { title, intro, isEmpty, week, words } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const isToday = week.live.length > 0 || week.sessions.some((session) => session.isToday);
  useEffect(() => {
    if (!isToday) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void revalidate();
    }, LOOKS);
    return () => clearInterval(timer);
  }, [isToday, revalidate]);
  return (
    <main>
      <PageHeader title={title} intro={intro}>
        {isEmpty && week.join.length > 0 ? (
          <p className="flex flex-wrap gap-3">
            {week.join.map((join) => (
              <a key={join.href} href={join.href} target="_blank" rel="noopener noreferrer" className={buttonClass("outline")}>
                {join.label}
                <IconExternalLink className="size-4.5" />
              </a>
            ))}
          </p>
        ) : null}
      </PageHeader>
      {isEmpty ? null : (
        <div className="site-width pb-20 lg:pb-28">
          <WholeWeek week={week} words={words} />
        </div>
      )}
    </main>
  );
}

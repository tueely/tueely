// A page the owner wrote: about us, privacy, anything. /:page.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { excerptOf, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely, missingPage } from "../../../server/index.js";
import { Markdown, PageHeader, Photo } from "../../../ui/index.js";
import { People } from "../people.js";
import { getPublishedPage, listPeople } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const page = await getPublishedPage(db, params.page ?? "");
  if (!page) throw missingPage(site);
  const people = page.showsPeople ? await listPeople(db) : [];
  const description = page.intro || excerptOf(page.body, 160);
  return {
    meta: getPageMeta(context, request, { title: page.title, ...(description ? { description } : {}), ...(page.imageUrl ? { image: page.imageUrl } : {}) }),
    page: { title: page.title, intro: page.intro, body: withoutLinks(page.body, site.isOff), imageUrl: page.imageUrl, imageAlt: page.imageAlt },
    people,
    peopleTitle: site.t("website.people.title"),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function WrittenPage() {
  const { page, people, peopleTitle } = useLoaderData<typeof loader>();
  return (
    <main className="pb-[clamp(4rem,8vw,8rem)]">
      <PageHeader title={page.title} intro={page.intro || null} />
      {page.imageUrl ? (
        <div className="site-width mb-14 lg:mb-20">
          <Photo priority src={page.imageUrl} alt={page.imageAlt} className="aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:aspect-[21/9]" />
        </div>
      ) : null}
      {page.body ? (
        <div className="site-width">
          <Markdown text={page.body} className="max-w-[42rem] lg:ml-[calc((100%-42rem)/2.6)]" />
        </div>
      ) : null}
      {people.length > 0 ? <People title={peopleTitle} people={people} className="site-width pt-20 lg:pt-28" /> : null}
    </main>
  );
}

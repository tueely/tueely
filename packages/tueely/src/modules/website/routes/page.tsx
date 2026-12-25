// A page the owner wrote: about us, privacy, anything. /:page. Its text
// first, then the people when they're asked for, then its sections.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { excerptOf, searchable, withoutLinks } from "../../../core/index.js";
import { getPageMeta, getTueely, nothingAt } from "../../../server/index.js";
import { Markdown, PageHeader, Photo, SectionHeading, type PageHandle } from "../../../ui/index.js";
import { People } from "../people.js";
import { peopleData, sectionViews } from "../section-data.js";
import { Sections } from "../sections.js";
import { getPublishedPage } from "../server.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const page = await getPublishedPage(db, params.page ?? "");
  if (!page) throw await nothingAt(context, request);
  const [people, sections] = await Promise.all([page.showsPeople ? peopleData(context) : null, sectionViews(context, request, page.sections)]);
  const description = page.intro || excerptOf(page.body, 160);
  return {
    meta: getPageMeta(context, request, { title: page.title, ...(description ? { description } : {}), ...(page.imageUrl ? { image: page.imageUrl } : {}) }),
    page: { title: page.title, intro: page.intro, body: withoutLinks(page.body, site.isOff), imageUrl: page.imageUrl, imageAlt: page.imageAlt },
    people: people && people.teams.length > 0 ? people : null,
    peopleTitle: site.t("website.people.title"),
    // A form is often called what its page is called.
    sections: sections.map((section) => (isSame(section.title, page.title) ? { ...section, title: "" } : section)),
  };
}

const isSame = (a: string, b: string) => searchable(a.trim()) === searchable(b.trim());

export const handle: PageHandle<Awaited<ReturnType<typeof loader>>> = { tueely: { header: "top", footer: (data) => (data?.sections.at(-1)?.kind === "visit" ? "short" : "full") } };

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function WrittenPage() {
  const { page, people, peopleTitle, sections } = useLoaderData<typeof loader>();
  const { body, imageUrl, title } = page;
  const onlySections = !imageUrl && !body && !people;
  // The last thing on the page leaves room before the foot. A section brings its own.
  const room = sections.length > 0 ? "pb-[clamp(2rem,4vw,4rem)]" : "pb-[clamp(4rem,8vw,8rem)]";
  return (
    <main>
      <PageHeader title={title} intro={page.intro || null} flush={onlySections && sections.length > 0 && sections[0]?.tone !== "plain"} />
      {imageUrl || body || people ? (
        <div className={`site-width grid gap-14 lg:gap-20 ${room}`}>
          {imageUrl ? <Photo priority src={imageUrl} alt={page.imageAlt} className="aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:aspect-[21/9]" /> : null}
          {body ? <Markdown text={body} className="mx-auto w-full max-w-[42rem]" /> : null}
          {people ? (
            // Right under the page's title, "The people" says nothing more.
            <section aria-labelledby="people-title" className={body ? "pt-6" : ""}>
              <SectionHeading title={<span id="people-title">{peopleTitle}</span>} className={body ? "" : "sr-only"} />
              <People people={people} />
            </section>
          ) : null}
        </div>
      ) : sections.length === 0 ? (
        <div className={room} />
      ) : null}
      <Sections sections={sections} underTitle={onlySections} />
    </main>
  );
}

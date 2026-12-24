// Where the business is, when it's open and how to reach it, all from the
// details the owner keeps in the admin.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getSiteData, getTueely } from "../../../server/index.js";
import { ContactDetails, HoursChanges, HoursTable, Markdown, OpenStatus, PageHeader, Photo, Questions, SectionHeading } from "../../../ui/index.js";
import { listFeaturedPhotos } from "../../gallery/server.js";
import { listFaqs, shownFaqs } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const [{ hours, contact }, faqs, photos] = await Promise.all([getSiteData(context, request), listFaqs(db, { featured: true }), site.has("gallery") ? listFeaturedPhotos(db, 2) : []]);
  return {
    meta: getPageMeta(context, request, { title: site.t("website.visit.title"), description: site.t("website.visit.intro") }),
    title: site.t("website.visit.title"),
    intro: site.t("website.visit.intro"),
    hours,
    contact,
    photos: photos.map(({ id, imageUrl, alt }) => ({ id, imageUrl, alt })),
    faqs: shownFaqs(site, faqs.slice(0, 6)),
    faqsTitle: site.t("website.home.faq"),
    allFaqs: { href: site.href("website.faq"), label: site.t("website.home.allFaqs") },
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function VisitPage() {
  const { title, intro, hours, contact, photos, faqs, faqsTitle, allFaqs } = useLoaderData<typeof loader>();
  return (
    <main>
      <PageHeader title={title} intro={intro} />
      <div className="site-width grid gap-x-16 gap-y-12 lg:grid-cols-2">
        {hours ? (
          <section aria-label={hours.title} className="rounded-card bg-muted p-6 sm:p-9">
            <OpenStatus status={hours.status} className="mb-4 text-lg!" />
            <HoursTable hours={hours} className="max-w-none! text-base!" />
            <HoursChanges hours={hours} className="mt-5 text-muted-foreground" />
          </section>
        ) : null}
        <div className="flex flex-col justify-between gap-10">
          {contact ? <ContactDetails contact={contact} className="text-lg!" /> : null}
          {photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {photos.map((photo) => (
                <Photo key={photo.id} src={photo.imageUrl} alt={photo.alt} className="aspect-[4/3] rounded-photo" />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <section className="section-pad site-width">
        {faqs.length > 0 ? (
          <>
            <SectionHeading title={faqsTitle} link={allFaqs} />
            <Questions className="max-w-4xl" items={faqs.map((faq) => ({ id: faq.id, question: faq.question, answer: <Markdown text={faq.answer} className="text-base!" /> }))} />
          </>
        ) : null}
      </section>
    </main>
  );
}

// Where the business is, when it's open and how to reach it, all from the
// details the owner keeps in the admin.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import type { ContactView } from "../../../core/index.js";
import { getPageMeta, getSiteData, getTueely } from "../../../server/index.js";
import {
  buttonClass,
  ContactDetails,
  EmailText,
  HoursChanges,
  HoursTable,
  IconMail,
  IconMapPin,
  IconPhone,
  Markdown,
  OpenStatus,
  PageHeader,
  PAGE_TOP,
  Photo,
  Questions,
  SectionHeading,
} from "../../../ui/index.js";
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

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

/** The address as big as a street sign, and a button for each way to get there or get in touch. */
function Place({ contact: { phone, email }, address }: { readonly contact: ContactView; readonly address: NonNullable<ContactView["address"]> }) {
  const other = buttonClass("secondary", "lg");
  return (
    <>
      <p className="display-lg max-w-[15ch]">{address.text}</p>
      <p className="mt-7 flex flex-wrap gap-3">
        <a href={address.mapUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg")}>
          <IconMapPin className="size-[1.15em]" />
          {address.directions}
        </a>
        {phone ? (
          <a href={phone.href} className={other}>
            <IconPhone className="size-[1.15em]" />
            {phone.text}
          </a>
        ) : null}
        {email ? (
          <a href={email.href} className={other}>
            <IconMail className="size-[1.15em]" />
            <span className="min-w-0 wrap-anywhere">
              <EmailText>{email.text}</EmailText>
            </span>
          </a>
        ) : null}
      </p>
    </>
  );
}

export default function VisitPage() {
  const { title, intro, hours, contact, photos, faqs, faqsTitle, allFaqs } = useLoaderData<typeof loader>();
  return (
    <main>
      <PageHeader title={title} intro={intro} />
      {/* The hours stand beside the address and the photos. On a phone they come between them. */}
      <div className="site-width grid grid-cols-1 gap-x-[clamp(2rem,6vw,6rem)] gap-y-11 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        {contact ? (
          <section aria-label={contact.title}>
            {contact.address ? <Place contact={contact} address={contact.address} /> : <ContactDetails contact={contact} className="text-lg!" />}
          </section>
        ) : null}
        {hours ? (
          <section aria-label={hours.title} className="self-start rounded-card bg-muted p-6 sm:p-9 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <OpenStatus status={hours.status} className="mb-4 text-lg!" />
            <HoursTable hours={hours} className="max-w-none! text-base!" />
            <HoursChanges hours={hours} className="mt-5 text-muted-foreground" />
          </section>
        ) : null}
        {photos.length > 0 ? (
          <div className={`grid gap-3 sm:gap-4 ${photos.length > 1 ? "grid-cols-2" : ""}`}>
            {photos.map((photo) => (
              <Photo key={photo.id} src={photo.imageUrl} alt={photo.alt} className={`rounded-photo lg:h-full lg:min-h-52 ${photos.length > 1 ? "aspect-[4/3]" : "aspect-[16/9]"} lg:aspect-auto`} />
            ))}
          </div>
        ) : null}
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

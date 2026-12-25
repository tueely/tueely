// Every question, grouped by topic, with structured data so search engines
// can answer from it.
import { Link, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { markdownText } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { buttonClass, JsonLd, Markdown, PageHeader, PAGE_TOP, Questions } from "../../../ui/index.js";
import { listFaqs, shownFaqs } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const faqs = shownFaqs(site, await listFaqs(db));
  const topics = [...new Set(faqs.map((faq) => faq.topic))];
  return {
    meta: getPageMeta(context, request, { title: site.t("website.faq.title"), description: site.t("website.faq.intro") }),
    structuredData: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: markdownText(faq.answer) } })),
    },
    groups: topics.map((topic) => ({ topic, faqs: faqs.filter((faq) => faq.topic === topic) })),
    words: { title: site.t("website.faq.title"), intro: site.t("website.faq.intro"), empty: site.t("website.faq.empty"), more: site.t("website.faq.more") },
    ask: site.hasRoute("enquiries.contact") ? { href: site.href("enquiries.contact"), label: site.t("enquiries.contact.title") } : null,
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function FaqPage() {
  const { groups, words, ask, structuredData } = useLoaderData<typeof loader>();
  return (
    <main className="pb-[clamp(4rem,8vw,8rem)]">
      {groups.length > 0 ? <JsonLd data={structuredData} /> : null}
      <PageHeader title={words.title} intro={words.intro} />
      <div className="site-width grid gap-16">
        {groups.length === 0 ? <p className="text-lg text-muted-foreground">{words.empty}</p> : null}
        {groups.map((group) => (
          <section key={group.topic} className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
            {group.topic ? <h2 className="display-sm lg:sticky lg:top-clear lg:self-start">{group.topic}</h2> : <span aria-hidden="true" className="hidden lg:block" />}
            <Questions items={group.faqs.map((faq) => ({ id: faq.id, question: faq.question, answer: <Markdown text={faq.answer} className="text-base!" /> }))} />
          </section>
        ))}
        {ask ? (
          <p className="flex flex-wrap items-center gap-x-6 gap-y-4 text-lg font-semibold">
            {words.more}
            <Link to={ask.href} className={buttonClass("primary")}>
              {ask.label}
            </Link>
          </p>
        ) : null}
      </div>
    </main>
  );
}

// The quote page: what someone needs, for when and how many, for staff to
// price and answer. Restaurants call it catering.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { EnquiryForm } from "../enquiry-form.js";
import { enquiryAction, enquiryPage } from "../page.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site, settings } = getTueely(context);
  return {
    meta: getPageMeta(context, request, { title: site.t("enquiries.quote.title") }),
    title: site.t("enquiries.quote.title"),
    intro: site.t("enquiries.quote.intro"),
    note: ((await settings.get<string>("enquiries.quoteNote")) ?? "").trim(),
    href: site.href("enquiries.quote"),
    ...(await enquiryPage(context)),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  return enquiryAction(context, request, "quote");
}

export default function QuotePage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{data.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{data.intro}</p>
      {data.note ? <p className="mt-4 whitespace-pre-line rounded-card border border-border bg-card p-4 text-sm text-foreground">{data.note}</p> : null}
      <div className="mt-8">
        <EnquiryForm kind="quote" words={data.words} open={data.open} dates={data.dates} href={data.href} />
      </div>
    </main>
  );
}

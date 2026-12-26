// The quote page: what someone needs, for when and how many, for staff to
// price and answer. Restaurants call it catering.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PAGE_TOP } from "../../../ui/index.js";
import { EnquiryForm } from "../enquiry-form.js";
import { EnquiryPageFrame } from "../page-frame.js";
import { enquiryAction, enquiryPage } from "../page.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site, settings } = getTueely(context);
  return {
    meta: getPageMeta(context, request, { title: site.t("enquiries.quote.title"), description: site.t("enquiries.quote.intro") }),
    title: site.t("enquiries.quote.title"),
    intro: site.t("enquiries.quote.intro"),
    note: ((await settings.get<string>("enquiries.quoteNote")) ?? "").trim(),
    href: site.href("enquiries.quote"),
    ...(await enquiryPage(context, request)),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  return enquiryAction(context, request, "quote");
}

export default function QuotePage() {
  const { title, intro, note, findUs, contact, hours, ...form } = useLoaderData<typeof loader>();
  return (
    <EnquiryPageFrame title={title} intro={intro} note={note} findUs={findUs} contact={contact} hours={hours}>
      <EnquiryForm kind="quote" words={form.words} open={form.open} dates={form.dates} href={form.href} start={form.start} />
    </EnquiryPageFrame>
  );
}

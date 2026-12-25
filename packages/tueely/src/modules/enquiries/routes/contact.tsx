// The contact page: the business's details, and a form to send a message.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { PAGE_TOP } from "../../../ui/index.js";
import { EnquiryForm } from "../enquiry-form.js";
import { EnquiryPageFrame } from "../page-frame.js";
import { enquiryAction, enquiryPage } from "../page.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  return {
    meta: getPageMeta(context, request, { title: site.t("enquiries.contact.title"), description: site.t("enquiries.contact.intro") }),
    title: site.t("enquiries.contact.title"),
    intro: site.t("enquiries.contact.intro"),
    href: site.href("enquiries.contact"),
    ...(await enquiryPage(context, request)),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  return enquiryAction(context, request, "message");
}

export default function ContactPage() {
  const { title, intro, findUs, contact, hours, ...form } = useLoaderData<typeof loader>();
  return (
    <EnquiryPageFrame title={title} intro={intro} findUs={findUs} contact={contact} hours={hours}>
      <EnquiryForm kind="message" words={form.words} open={form.open} dates={form.dates} href={form.href} start={form.start} />
    </EnquiryPageFrame>
  );
}

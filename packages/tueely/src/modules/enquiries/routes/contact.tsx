// The contact page: the business's details, and a form to send a message.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { describeContact } from "../../../core/index.js";
import { getPageMeta, getTueely } from "../../../server/index.js";
import { ContactDetails } from "../../../ui/index.js";
import { EnquiryForm } from "../enquiry-form.js";
import { enquiryAction, enquiryPage } from "../page.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  return {
    meta: getPageMeta(context, request, { title: site.t("enquiries.contact.title") }),
    title: site.t("enquiries.contact.title"),
    intro: site.t("enquiries.contact.intro"),
    findUs: site.t("enquiries.findUs"),
    contact: describeContact(site.site.contact, site.t),
    href: site.href("enquiries.contact"),
    ...(await enquiryPage(context)),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  return enquiryAction(context, request, "message");
}

export default function ContactPage() {
  const data = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto grid max-w-5xl gap-12 px-6 py-12 md:grid-cols-[2fr_1fr]">
      <div>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{data.title}</h1>
        <p className="mt-3 text-lg text-muted-foreground">{data.intro}</p>
        <div className="mt-8">
          <EnquiryForm kind="message" words={data.words} open={data.open} dates={data.dates} href={data.href} />
        </div>
      </div>
      {data.contact ? (
        <aside className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-semibold text-foreground">{data.findUs}</h2>
          <ContactDetails contact={data.contact} />
        </aside>
      ) : null}
    </main>
  );
}

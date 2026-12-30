// A form's own page: /forms/:form.
import { useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { excerptOf } from "../../../core/index.js";
import { getPageMeta, getSiteData, getTueely, missingPage } from "../../../server/index.js";
import { ContactDetails, Markdown, PageHeader, PAGE_TOP } from "../../../ui/index.js";
import { FormView } from "../form-view.js";
import { formView, takeAnswer } from "../page.js";
import { getForm } from "../store.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const found = await getForm(db, { slug: params.form ?? "" });
  if (!found) throw missingPage(site);
  const [form, { contact }] = await Promise.all([formView(context, found, request), getSiteData(context, request)]);
  const description = excerptOf(found.intro, 160);
  return {
    meta: getPageMeta(context, request, { title: found.title, ...(description ? { description } : {}) }),
    form,
    help: site.t("forms.help"),
    // Someone who's stuck wants to talk to someone, not to come by.
    contact: contact?.phone || contact?.email ? { ...contact, address: null } : null,
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db, site } = getTueely(context);
  const form = await getForm(db, { slug: params.form ?? "" });
  if (!form) throw missingPage(site);
  return takeAnswer(context, request, form);
}

export default function FormPage() {
  const { form, help, contact } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const aside = contact ? (
    <section aria-label={help}>
      <h2 className="mb-3 text-lg font-bold">{help}</h2>
      <ContactDetails contact={contact} />
    </section>
  ) : null;
  const hasParts = form.questions.some((question) => question.kind === "heading");
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={form.title} intro={form.intro ? <Markdown text={form.intro} className="text-lg!" /> : null} />
      <div className={`site-width ${hasParts ? "" : "grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1fr)_23rem] xl:gap-x-24"}`}>
        {hasParts ? (
          <FormView form={form} result={result} wide aside={aside} />
        ) : (
          <>
            <div className="max-w-3xl">
              <FormView form={form} result={result} />
            </div>
            <aside>{aside}</aside>
          </>
        )}
      </div>
    </main>
  );
}

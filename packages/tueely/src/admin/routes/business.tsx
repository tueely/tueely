// The business's own details: its name, what it is, how to reach it, and
// where else it is online. They're used everywhere: the header, the footer,
// search engines, orders and receipts.
import { useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { CORE_VOCABULARY, readBusiness, type BusinessDetails } from "../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../server/index.js";
import { Button, Field, IconButton, IconPlus, IconTrash, Input, TextArea } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, SaveBar, useAdminWords, wordsUnder } from "../parts.js";

const MOST_LINKS = 8;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.business");
  const { site } = getTueely(context);
  const { name, tagline, description, contact, links } = site.site;
  return {
    details: {
      name,
      tagline: tagline ?? "",
      description: description ?? "",
      phone: contact?.phone ?? "",
      email: contact?.email ?? "",
      street: contact?.address?.street ?? "",
      city: contact?.address?.city ?? "",
      region: contact?.address?.region ?? "",
      postalCode: contact?.address?.postalCode ?? "",
    },
    links: (links ?? []).map((link) => ({ ...link })),
    words: { title: site.t("core.admin.business"), about: site.t("core.admin.businessAbout"), add: site.t("core.admin.add"), remove: site.t("core.admin.remove"), ...wordsUnder(site.t, CORE_VOCABULARY, "core.business.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.business");
  const { site, settings, db } = getTueely(context);
  const form = await request.formData();
  const text = (name: string, max = 200) => formText(form, name, max);
  const street = text("street", 120);
  const city = text("city", 120);
  if (Boolean(street) !== Boolean(city)) return { ok: false as const, message: site.t("core.business.badAddress") };

  const labels = form.getAll("linkLabel").map(String);
  const links = form
    .getAll("linkHref")
    .map((href, index) => ({ label: (labels[index] ?? "").trim(), href: String(href).trim() }))
    .filter((link) => link.label || link.href);
  const country = site.site.contact?.address?.country;
  const details: BusinessDetails = readBusiness({
    name: text("name", 80),
    tagline: text("tagline", 120),
    description: text("description", 400),
    phone: text("phone", 40),
    email: text("email", 254),
    address: street ? { street, city, region: text("region", 60), postalCode: text("postalCode", 20), ...(country ? { country } : {}) } : null,
    links,
  });
  // A link that was dropped on the way in had something wrong with it.
  if ((details.links?.length ?? 0) < links.length) return { ok: false as const, message: site.t("core.business.badLink") };
  await settings.set("core.business", details);
  await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.business") });
  return { ok: true as const };
}

export default function BusinessPage() {
  const { details, links: saved, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [links, setLinks] = useState(() => (saved.length > 0 ? saved : [{ label: "", href: "" }]).map((link, key) => ({ ...link, key })));

  return (
    <AdminPage title={words.title} description={words.about} narrow>
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <Form method="post" className="grid gap-6">
        <AdminSection title={words["core.business.about"]}>
          <div className="grid gap-5">
            <Field label={words["core.business.name"]}>{(ids) => <Input {...ids} name="name" defaultValue={details.name} required maxLength={80} />}</Field>
            <Field label={words["core.business.tagline"]} hint={words["core.business.taglineHint"]}>
              {(ids) => <Input {...ids} name="tagline" defaultValue={details.tagline} maxLength={120} />}
            </Field>
            <Field label={words["core.business.description"]} hint={words["core.business.descriptionHint"]}>
              {(ids) => <TextArea {...ids} name="description" defaultValue={details.description} maxLength={400} rows={3} />}
            </Field>
          </div>
        </AdminSection>

        <AdminSection title={words["core.business.reach"]}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={words["core.business.phone"]} hint={words["core.business.phoneHint"]}>
              {(ids) => <Input {...ids} name="phone" type="tel" defaultValue={details.phone} maxLength={40} />}
            </Field>
            <Field label={words["core.business.email"]}>{(ids) => <Input {...ids} name="email" type="email" defaultValue={details.email} maxLength={254} />}</Field>
            <Field label={words["core.business.street"]} hint={words["core.business.addressHint"]} className="sm:col-span-2">
              {(ids) => <Input {...ids} name="street" defaultValue={details.street} maxLength={120} autoComplete="street-address" />}
            </Field>
            <Field label={words["core.business.city"]}>{(ids) => <Input {...ids} name="city" defaultValue={details.city} maxLength={120} />}</Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={words["core.business.region"]}>{(ids) => <Input {...ids} name="region" defaultValue={details.region} maxLength={60} />}</Field>
              <Field label={words["core.business.postalCode"]}>{(ids) => <Input {...ids} name="postalCode" defaultValue={details.postalCode} maxLength={20} />}</Field>
            </div>
          </div>
        </AdminSection>

        <AdminSection title={words["core.business.links"]} description={words["core.business.linksHint"]}>
          <ul className="grid gap-3">
            {links.map((link, index) => (
              <li key={link.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 max-sm:border-b max-sm:border-border max-sm:pb-4 max-sm:last:border-0 max-sm:last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)_auto]">
                <Input name="linkLabel" defaultValue={link.label} aria-label={words["core.business.linkLabel"]} placeholder="Instagram" maxLength={40} />
                <Input name="linkHref" type="url" defaultValue={link.href} aria-label={words["core.business.linkHref"]} placeholder="https://" maxLength={300} className="max-sm:order-last max-sm:col-span-2" />
                <IconButton aria-label={`${words.remove}: ${link.label || index + 1}`} onClick={() => setLinks((all) => all.filter((entry) => entry.key !== link.key))}>
                  <IconTrash className="size-4.5" />
                </IconButton>
              </li>
            ))}
          </ul>
          {links.length < MOST_LINKS ? (
            <Button type="button" tone="secondary" size="sm" className={links.length > 0 ? "mt-4" : ""} onClick={() => setLinks((all) => [...all, { label: "", href: "", key: Math.max(-1, ...all.map((entry) => entry.key)) + 1 }])}>
              <IconPlus className="size-4" />
              {words.add}
            </Button>
          ) : null}
        </AdminSection>
        <SaveBar />
      </Form>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

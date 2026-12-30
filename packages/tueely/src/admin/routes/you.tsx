// One's own page: the name others see, and which account and role it is.
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { formText, getTueely, requireStaff, setOwnName } from "../../server/index.js";
import { Field, Input } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, SaveBar, wordsFor } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request);
  const { site } = getTueely(context);
  return {
    name: staff.name.includes("@") ? "" : staff.name,
    about: site.t("core.you.about", { email: staff.email, role: site.t(`core.role.${staff.role}`) }),
    words: wordsFor(site.t, ["core.you.title", "core.you.name", "core.you.nameHint", "core.admin.saved"]),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request);
  await setOwnName(getTueely(context), staff, formText(await request.formData(), "name", 80));
  return { ok: true as const };
}

export default function YouPage() {
  const { name, about, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <AdminPage title={w["core.you.title"]} description={about} narrow>
      <ActionNotice result={result} saved={w["core.admin.saved"]} />
      <Form method="post" className="grid gap-6">
        <AdminSection>
          <Field label={w["core.you.name"]} hint={w["core.you.nameHint"]}>
            {(ids) => <Input {...ids} name="name" defaultValue={name} maxLength={80} autoComplete="name" className="max-w-sm" />}
          </Field>
        </AdminSection>
        <SaveBar />
      </Form>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

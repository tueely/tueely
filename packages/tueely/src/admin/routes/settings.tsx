// Settings: every setting a module offers the owner, in sections, asked for
// in the way the setting says. Each value is checked before anything is saved.
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { checkSetting, readSettingText, settingInput, settingText, type ResolvedSetting, type ResolvedSite, type SettingInput } from "../../core/index.js";
import { getTueely, logActivity, requireStaff } from "../../server/index.js";
import { Field, Input, Select, Switch, TextArea } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, SaveBar } from "../parts.js";

/** The settings the screen shows: those with a label and an input. */
function editable(site: ResolvedSite): Array<[string, ResolvedSetting, SettingInput]> {
  const list: Array<[string, ResolvedSetting, SettingInput]> = [];
  for (const [key, definition] of site.settings) {
    const input = settingInput(definition);
    if (definition.label && input) list.push([key, definition, input]);
  }
  return list;
}

function sectionOf(definition: ResolvedSetting): string {
  return definition.section ?? (definition.module === "core" ? "core.setting.website" : `${definition.module}.title`);
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.settings");
  const { site, settings } = getTueely(context);
  const { currency } = site.site;
  const sections = new Map<string, Array<Record<string, unknown>>>();
  for (const [key, definition, input] of editable(site)) {
    const value = await settings.get(key);
    const section = sectionOf(definition);
    const fields = sections.get(section) ?? [];
    fields.push({
      key,
      label: site.t(definition.label ?? key),
      hint: definition.hint ? site.t(definition.hint) : null,
      kind: input.kind,
      text: settingText(input, value, currency),
      checked: value === true,
      multiline: input.kind === "text" && input.multiline === true,
      maxLength: input.kind === "text" ? (input.maxLength ?? null) : null,
      unit: input.kind === "number" && input.unit ? site.t(input.unit) : input.kind === "percent" ? "%" : input.kind === "money" ? currency : null,
      choices: input.kind === "choice" ? input.choices.map((choice) => ({ value: choice.value, label: site.t(choice.label) })) : [],
    });
    sections.set(section, fields);
  }
  return {
    sections: [...sections].map(([title, fields]) => ({ id: title.replace(/[^a-zA-Z]+/g, "-"), title: site.t(title), fields: fields as unknown as SettingField[] })),
    words: {
      title: site.t("core.admin.settings"),
      about: site.t("core.admin.settingsAbout"),
      save: site.t("core.admin.save"),
      saved: site.t("core.admin.saved"),
      none: site.t("core.admin.none"),
    },
  };
}

interface SettingField {
  key: string;
  label: string;
  hint: string | null;
  kind: SettingInput["kind"];
  text: string;
  checked: boolean;
  multiline: boolean;
  maxLength: number | null;
  unit: string | null;
  choices: Array<{ value: string; label: string }>;
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.settings");
  const { site, settings, db } = getTueely(context);
  const form = await request.formData();
  const errors: Record<string, string> = {};
  const changes: Array<[string, unknown, string]> = [];

  for (const [key, definition, input] of editable(site)) {
    // Only settings that were on the form: a switch left off sends nothing, so each sends a marker.
    if (form.get(`shown:${key}`) === null) continue;
    const raw = form.get(`s:${key}`);
    const read = readSettingText(input, typeof raw === "string" ? raw : null, site.site.currency);
    const check = read.ok ? checkSetting(definition, read.value, site.site.currency) : read;
    if (!check.ok) {
      errors[key] = site.t(check.problem.key, check.problem.values);
      continue;
    }
    const current = await settings.get(key);
    if (JSON.stringify(current) !== JSON.stringify(check.value)) changes.push([key, check.value, site.t(definition.label ?? key)]);
  }
  if (Object.keys(errors).length > 0) return { ok: false as const, errors, message: site.t("core.admin.checkMarked") };
  for (const [key, value] of changes) await settings.set(key, value);
  if (changes.length > 0) {
    await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.settings", { names: changes.map(([, , name]) => name).join(", ") }) });
  }
  return { ok: true as const, errors: {} as Record<string, string> };
}

export default function SettingsPage() {
  const { sections, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const errors: Record<string, string> = result?.errors ?? {};

  return (
    <AdminPage title={words.title} description={words.about}>
      <ActionNotice result={result} saved={words.saved} />
      {sections.length === 0 ? <p className="text-muted-foreground">{words.none}</p> : null}
      <Form method="post" className="flex flex-col gap-6">
        <div className="grid items-start gap-x-10 gap-y-6 xl:grid-cols-[12rem_minmax(0,1fr)]">
          {sections.length > 2 ? (
            <nav aria-label={words.title} className="sticky top-10 hidden xl:block">
              <ul className="grid gap-0.5 text-[0.9375rem]">
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="block rounded-[min(var(--radius-control),0.625rem)] px-3 py-2 text-muted-foreground hover:bg-card hover:text-foreground">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          <div className="grid max-w-3xl gap-6">
            {sections.map((section) => (
              <div key={section.id} id={section.id} className="scroll-mt-20 lg:scroll-mt-10">
                <AdminSection title={section.title}>
                  <ul className="divide-y divide-border">
                    {section.fields.map((field) => (
                      <li key={field.key} className="py-4 first:pt-0 last:pb-0">
                        <SettingControl field={field} error={errors[field.key]} />
                      </li>
                    ))}
                  </ul>
                </AdminSection>
              </div>
            ))}
          </div>
        </div>
        {sections.length > 0 ? <SaveBar /> : null}
      </Form>
    </AdminPage>
  );
}

function SettingControl({ field, error }: { field: SettingField; error: string | undefined }) {
  const name = `s:${field.key}`;
  const marker = <input type="hidden" name={`shown:${field.key}`} value="1" />;
  const words = { label: field.label, hint: field.hint ?? undefined, error };
  if (field.kind === "switch") {
    return (
      <div>
        {marker}
        <Switch name={name} value="true" defaultChecked={field.checked} label={field.label} {...(field.hint ? { hint: field.hint } : {})} />
        {error ? <p className="mt-1 text-[0.8125rem] font-semibold text-danger">{error}</p> : null}
      </div>
    );
  }
  if (field.kind === "choice") {
    return (
      <Field {...words} className="sm:grid! sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:items-center sm:gap-x-6">
        {(ids) => (
          <div>
            {marker}
            <Select {...ids} name={name} defaultValue={field.text}>
              {field.choices.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </Select>
          </div>
        )}
      </Field>
    );
  }
  if (field.kind === "text") {
    return (
      <Field {...words}>
        {(ids) => (
          <div>
            {marker}
            {field.multiline ? (
              <TextArea {...ids} name={name} defaultValue={field.text} rows={3} maxLength={field.maxLength ?? undefined} />
            ) : (
              <Input {...ids} name={name} defaultValue={field.text} maxLength={field.maxLength ?? undefined} />
            )}
          </div>
        )}
      </Field>
    );
  }
  return (
    <Field {...words} beside>
      {(ids) => (
        <div className="relative w-36">
          {marker}
          <Input {...ids} name={name} defaultValue={field.text} maxLength={field.maxLength ?? undefined} inputMode={field.kind === "number" || field.kind === "numbers" ? "numeric" : "decimal"} className={field.unit ? "pr-18!" : ""} />
          {field.unit ? <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-muted-foreground">{field.unit}</span> : null}
        </div>
      )}
    </Field>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

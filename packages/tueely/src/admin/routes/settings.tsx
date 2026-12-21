// Settings: every setting a module offers the owner, in sections, asked for
// in the way the setting says. Each value is checked before anything is saved.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { checkSetting, readSettingText, settingInput, settingText, type ResolvedSetting, type ResolvedSite, type SettingInput } from "../../core/index.js";
import { getTueely, logActivity, requireStaff } from "../../server/index.js";
import { Button, Checkbox, Field, Input, Select, TextArea } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection } from "../index.js";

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
    sections: [...sections].map(([title, fields]) => ({ title: site.t(title), fields: fields as unknown as SettingField[] })),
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
  const busy = useNavigation().state !== "idle";
  const errors: Record<string, string> = result?.errors ?? {};

  return (
    <AdminPage title={words.title} description={words.about}>
      <ActionNotice result={result} saved={words.saved} />
      {sections.length === 0 ? <p className="text-muted-foreground">{words.none}</p> : null}
      <Form method="post" className="flex flex-col gap-6">
        {sections.map((section) => (
          <AdminSection key={section.title} title={section.title}>
            <div className="flex flex-col gap-5">
              {section.fields.map((field) => (
                <SettingControl key={field.key} field={field} error={errors[field.key]} />
              ))}
            </div>
          </AdminSection>
        ))}
        {sections.length > 0 ? (
          <div>
            <Button disabled={busy} size="lg">
              {words.save}
            </Button>
          </div>
        ) : null}
      </Form>
    </AdminPage>
  );
}

function SettingControl({ field, error }: { field: SettingField; error: string | undefined }) {
  const name = `s:${field.key}`;
  const marker = <input type="hidden" name={`shown:${field.key}`} value="1" />;
  if (field.kind === "switch") {
    return (
      <div>
        {marker}
        <Checkbox name={name} value="true" defaultChecked={field.checked} label={field.label} {...(field.hint ? { hint: field.hint } : {})} />
        {error ? <p className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
      </div>
    );
  }
  return (
    <Field label={field.label} hint={field.hint ?? undefined} error={error}>
      {(ids) => (
        <div className="flex items-center gap-2">
          {marker}
          {field.kind === "choice" ? (
            <Select {...ids} name={name} defaultValue={field.text} className="max-w-md">
              {field.choices.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </Select>
          ) : field.multiline ? (
            <TextArea {...ids} name={name} defaultValue={field.text} maxLength={field.maxLength ?? undefined} />
          ) : (
            <Input
              {...ids}
              name={name}
              defaultValue={field.text}
              maxLength={field.maxLength ?? undefined}
              inputMode={field.kind === "number" || field.kind === "numbers" ? "numeric" : field.kind === "text" ? undefined : "decimal"}
              className={field.kind === "text" ? "" : "max-w-40"}
            />
          )}
          {field.unit ? <span className="text-sm text-muted-foreground">{field.unit}</span> : null}
        </div>
      )}
    </Field>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

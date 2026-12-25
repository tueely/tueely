// The Features page: every module in the site's config, with a switch. Off
// takes its pages and links from the site and the admin at once, and keeps
// what's in it.
import { useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import type { IconName } from "../../core/index.js";
import { formChecked, formText, getTueely, logActivity, requireStaff } from "../../server/index.js";
import { NamedIcon } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, useAdminWords } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.features");
  const { site } = getTueely(context);
  const { whole } = site;
  const nameOf = (name: string) => {
    const mod = whole.modules.find((entry) => entry.name === name);
    return mod?.title ? whole.t(mod.title) : name;
  };
  return {
    features: whole.modules.map((mod) => {
      const needs = (mod.requires ?? []).filter((name) => name !== "core");
      const without = whole.without([mod.name]);
      const alsoOff = site.modules.filter((entry) => entry.name !== mod.name && !without.has(entry.name)).map((entry) => nameOf(entry.name));
      return {
        name: mod.name,
        title: nameOf(mod.name),
        about: mod.about ? whole.t(mod.about) : null,
        icon: (mod.icon ?? "page") as IconName,
        on: site.has(mod.name),
        // Can't work until these are on.
        blocked: needs.some((name) => !site.has(name)),
        note: needs.some((name) => !site.has(name))
          ? site.t("core.features.needs", { names: needs.filter((name) => !site.has(name)).map(nameOf).join(", ") })
          : site.has(mod.name) && alsoOff.length > 0
            ? site.t("core.features.alsoOff", { names: alsoOff.join(", ") })
            : null,
        label: site.t("core.features.switchOn", { name: nameOf(mod.name) }),
      };
    }),
    words: { title: site.t("core.admin.features"), intro: site.t("core.features.intro") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.features");
  const { site, settings, db } = getTueely(context);
  const form = await request.formData();
  const name = formText(form, "name", 40);
  const on = formChecked(form, "on");
  const mod = site.whole.modules.find((entry) => entry.name === name);
  if (!mod) return { ok: false as const, message: site.t("core.admin.error") };
  const stored = await settings.get<unknown>("core.features");
  const off = new Set(Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string") : []);
  if (on) off.delete(name);
  else off.add(name);
  await settings.set("core.features", [...off].sort());
  const title = mod.title ? site.whole.t(mod.title) : name;
  await logActivity(db, { actor: staff.name, module: "core", summary: site.t(on ? "core.activity.featureOn" : "core.activity.featureOff", { names: title }) });
  return { ok: true as const };
}

export default function FeaturesPage() {
  const { features, words } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={words.title} description={words.intro}>
      <AdminSection flush>
        <ul className="grid gap-px bg-border md:grid-cols-2">
          {features.map((feature) => (
            <Feature key={feature.name} feature={feature} />
          ))}
          {features.length % 2 === 1 ? <li aria-hidden="true" className="hidden bg-card md:block" /> : null}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}

type FeatureData = Awaited<ReturnType<typeof loader>>["features"][number];

function Feature({ feature }: { readonly feature: FeatureData }) {
  const fetcher = useFetcher<typeof action>();
  const word = useAdminWords();
  // Show the switch where it's going, not where it was.
  const on = fetcher.formData ? fetcher.formData.get("on") !== null : feature.on;
  return (
    <li className="bg-card p-5 sm:p-6">
      <fetcher.Form method="post" onChange={(event) => void fetcher.submit(event.currentTarget)}>
        <input type="hidden" name="name" value={feature.name} />
        <label className={`flex items-start gap-4 ${feature.blocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
          <span className={`grid size-11 shrink-0 place-items-center rounded-[min(var(--radius-control),0.625rem)] transition-colors ${on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
            <NamedIcon name={feature.icon} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{feature.title}</span>
            {feature.about ? <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{feature.about}</span> : null}
            {feature.note ? <span className="mt-2 block text-[0.8125rem] font-medium leading-snug">{feature.note}</span> : null}
          </span>
          <input type="checkbox" role="switch" name="on" value="1" checked={on} readOnly disabled={feature.blocked} aria-label={feature.label} className="switch-box mt-1" />
        </label>
      </fetcher.Form>
      {fetcher.data && !fetcher.data.ok ? (
        <div className="mt-3">
          <ActionNotice result={fetcher.data} saved={word("core.admin.saved")} />
        </div>
      ) : null}
    </li>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

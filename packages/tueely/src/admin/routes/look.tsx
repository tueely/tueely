// How the site looks: a ready-made look or a brand colour of the owner's
// own, how round the corners are, and the logo, with a preview beside it.
import { useEffect, useState, type CSSProperties } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { CORNERS, CORE_VOCABULARY, lookPalette, LOOK_NAMES, LOOKS, lookVariables, readLook, type Corners, type Look, type LookName, type Palette } from "../../core/index.js";
import { formText, getTueely, logActivity, readImageField, requireStaff } from "../../server/index.js";
import { Badge, buttonClass, ImageField, Input, Notice, Sign } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, SaveBar, useAdminWords, useDrawsLook, wordsUnder } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.look");
  const { site, settings } = getTueely(context);
  return {
    look: readLook(await settings.get("core.look")),
    siteName: site.site.name,
    siteLogo: site.site.logo ?? null,
    words: { title: site.t("core.admin.look"), ...wordsUnder(site.t, CORE_VOCABULARY, "core.look.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.look");
  const tueely = getTueely(context);
  const { site, settings, db } = tueely;
  const form = await request.formData();
  const before = readLook(await settings.get("core.look"));
  const choice = formText(form, "look", 20);
  const brand = formText(form, "brand", 20);
  const corners = formText(form, "corners", 20);
  if (choice === "own" && !readLook({ brand }).brand) return { ok: false as const, message: site.t("core.look.badBrand"), logo: false };
  const logo = await readImageField(tueely, form, "logo", before.logo ?? null);
  if (!logo.ok) return { ok: false as const, message: site.t("core.look.badLogo"), logo: true };
  await settings.set("core.look", readLook({ ...(choice === "own" ? { brand } : { name: choice }), corners, ...(logo.url ? { logo: logo.url } : {}) }));
  await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.look") });
  return { ok: true as const, logo: false };
}

type Choice = "site" | "own" | LookName;

export default function LookPage() {
  const { look, siteName, siteLogo, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const drawsLook = useDrawsLook();
  const [choice, setChoice] = useState<Choice>(look.brand ? "own" : (look.name ?? "site"));
  const [brand, setBrand] = useState(look.brand ?? "#1f6feb");
  const [corners, setCorners] = useState<Corners | "">(look.corners ?? "");
  const original = useOriginalColours();
  const own = readLook({ brand }).brand;
  const shown: Look = { ...(choice === "own" ? (own ? { brand: own } : {}) : choice === "site" ? {} : { name: choice }), ...(corners ? { corners } : {}) };
  // Without a look of its own, the preview shows the colours the site was built with.
  const preview = { ...(lookPalette(shown) ? {} : original), ...lookVariables(shown) } as CSSProperties;

  return (
    <AdminPage title={words.title} description={words["core.look.intro"]}>
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      {drawsLook ? null : <Notice tone="info">{words["core.look.notDrawn"]}</Notice>}
      <Form method="post" encType="multipart/form-data" className="grid gap-6">
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="grid gap-6">
            <AdminSection title={words["core.look.ready"]}>
              <div role="radiogroup" aria-label={words["core.look.ready"]} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <LookCard value="site" label={words["core.look.site"]} checked={choice === "site"} onChoose={setChoice} variables={original} />
                {LOOK_NAMES.map((name) => (
                  <LookCard key={name} value={name} label={words[`core.look.${name}`]} checked={choice === name} onChoose={setChoice} palette={LOOKS[name]} />
                ))}
              </div>
              <div className={`mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[min(var(--radius-card),0.875rem)] border p-4 ${choice === "own" ? "border-foreground ring-1 ring-foreground" : "border-border"}`}>
                <label className="flex min-w-48 flex-1 cursor-pointer items-start gap-3">
                  <input type="radio" name="look" value="own" checked={choice === "own"} onChange={() => setChoice("own")} className="mt-1 size-4 accent-[var(--color-foreground)]" />
                  <span>
                    <span className="block font-semibold">{words["core.look.own"]}</span>
                    <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">{words["core.look.ownHint"]}</span>
                  </span>
                </label>
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={words["core.look.own"]}
                    value={own ?? "#000000"}
                    onChange={(event) => {
                      setBrand(event.target.value);
                      setChoice("own");
                    }}
                    className="h-11 w-14 cursor-pointer rounded-[min(var(--radius-control),0.625rem)] border border-border bg-card p-1"
                  />
                  <Input
                    name="brand"
                    aria-label={words["core.look.own"]}
                    value={brand}
                    maxLength={7}
                    spellCheck={false}
                    onChange={(event) => {
                      const text = event.target.value.trim();
                      setBrand(text && !text.startsWith("#") ? `#${text}` : text);
                      setChoice("own");
                    }}
                    {...(choice === "own" && !own ? { "aria-invalid": true } : {})}
                    className="type-figures w-28!"
                  />
                </span>
              </div>
            </AdminSection>

            <AdminSection title={words["core.look.corners"]}>
              <div role="radiogroup" aria-label={words["core.look.corners"]} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(["", ...CORNERS] as const).map((value) => (
                  <label
                    key={value}
                    className="flex cursor-pointer flex-col gap-3 rounded-[min(var(--radius-card),0.875rem)] border border-border p-3.5 text-sm font-semibold has-[:checked]:border-foreground has-[:checked]:ring-1 has-[:checked]:ring-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
                  >
                    <input type="radio" name="corners" value={value} checked={corners === value} onChange={() => setCorners(value)} className="sr-only" />
                    <span aria-hidden="true" className="block h-14 overflow-hidden rounded-[min(var(--radius-control),0.5rem)] bg-muted">
                      <span
                        className="ml-4 mt-4 block size-full border-2 border-foreground/70 bg-card"
                        style={{ borderTopLeftRadius: value === "" ? "var(--radius-card)" : { square: 0, soft: "0.75rem", round: "1.75rem" }[value] }}
                      />
                    </span>
                    {value === "" ? words["core.look.site"] : words[`core.look.corners.${value}`]}
                  </label>
                ))}
              </div>
            </AdminSection>

            <AdminSection title={words["core.look.logo"]} description={words["core.look.logoHint"]}>
              <ImageField
                name="logo"
                label={words["core.look.logo"]}
                current={look.logo ?? null}
                shape="h-36"
                fit="contain"
                className="max-w-sm [&>legend]:sr-only"
                words={{ upload: words["core.look.upload"], url: words["core.look.url"], remove: words["core.look.removeLogo"], hint: word("core.photo.hint") }}
                {...(result?.logo ? { error: words["core.look.badLogo"] } : {})}
              />
            </AdminSection>
          </div>

          <section aria-label={words["core.look.preview"]} className="xl:sticky xl:top-8">
            <h2 className="mb-3 text-lg font-bold leading-snug">{words["core.look.preview"]}</h2>
            <div style={preview} className="overflow-hidden rounded-[1rem] border border-border bg-background text-foreground">
              <div className="bg-primary px-6 pb-8 pt-4 text-primary-foreground">
                <p className="mb-5 flex items-center gap-2.5">
                  {(look.logo ?? siteLogo) ? <img src={look.logo ?? siteLogo ?? ""} alt="" className="h-7 w-auto max-w-28 object-contain" /> : null}
                  <span className="display-xs text-[calc(1.125rem*var(--display-scale))]!">{siteName}</span>
                </p>
                <Sign text={siteName} lines={{ phone: 2, wide: 2 }} />
              </div>
              <div className="grid gap-4 px-6 py-6">
                <p className="text-[0.9375rem] leading-relaxed">
                  {words["core.look.previewText"]} <span className="text-link underline underline-offset-4">{words["core.look.previewLink"]}</span>
                </p>
                <p className="flex flex-wrap gap-2.5">
                  <span className={buttonClass("primary")}>{words["core.look.previewButton"]}</span>
                  <span className={buttonClass("secondary")}>{words["core.look.previewSecond"]}</span>
                </p>
                <div className="flex items-center gap-4 rounded-card border border-border bg-card p-3">
                  <span className="grid size-16 place-items-center rounded-photo bg-primary-soft">
                    <span className="type-display pt-[0.08em] text-3xl text-primary">{siteName[0]}</span>
                  </span>
                  <span className="grid gap-1.5">
                    <Badge tone="accent">{words["core.look.previewBadge"]}</Badge>
                    <span className="h-2 w-32 rounded-full bg-muted" />
                  </span>
                </div>
              </div>
              <div className="bg-ink px-6 py-5 text-ink-foreground">
                <span className="display-sm">{siteName}</span>
              </div>
            </div>
          </section>
        </div>
        <SaveBar />
      </Form>
    </AdminPage>
  );
}

function LookCard({ value, label, checked, onChoose, palette, variables }: { readonly value: Choice; readonly label: string; readonly checked: boolean; readonly onChoose: (value: Choice) => void; readonly palette?: Palette; readonly variables?: Readonly<Record<string, string>> }) {
  const colours = palette ?? {
    primary: variables?.["--color-primary"] ?? "var(--color-primary)",
    primaryForeground: variables?.["--color-primary-foreground"] ?? "var(--color-primary-foreground)",
    ink: variables?.["--color-ink"] ?? "var(--color-ink)",
    accent: variables?.["--color-accent"] ?? "var(--color-accent)",
    muted: variables?.["--color-muted"] ?? "var(--color-muted)",
  };
  return (
    <label className="cursor-pointer overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border border-border text-sm font-semibold has-[:checked]:border-foreground has-[:checked]:ring-1 has-[:checked]:ring-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
      <input type="radio" name="look" value={value} checked={checked} onChange={() => onChoose(value)} className="sr-only" />
      <span aria-hidden="true" className="block">
        <span className="type-display grid h-16 place-items-center pt-[0.1em] text-3xl" style={{ background: colours.primary, color: colours.primaryForeground }}>
          Aa
        </span>
        <span className="flex h-4">
          <span className="flex-[2]" style={{ background: colours.ink }} />
          <span className="flex-1" style={{ background: colours.accent }} />
          <span className="flex-1" style={{ background: colours.muted }} />
        </span>
      </span>
      <span className="block px-3 py-2.5">{label}</span>
    </label>
  );
}

const TOKENS = ["background", "foreground", "muted", "muted-foreground", "primary", "primary-foreground", "primary-hover", "primary-soft", "link", "accent", "accent-foreground", "ink", "ink-foreground", "border", "card"].map((name) => `--color-${name}`);

/** The colours the site's own CSS has, under any look the owner chose: the look's <style> is set aside for a moment to read them. */
function useOriginalColours(): Readonly<Record<string, string>> {
  const [colours, setColours] = useState<Readonly<Record<string, string>>>({});
  useEffect(() => {
    const sheet = document.querySelector<HTMLStyleElement>("style[data-tueely-look]")?.sheet;
    if (sheet) sheet.disabled = true;
    const style = getComputedStyle(document.documentElement);
    setColours(Object.fromEntries(TOKENS.map((name) => [name, style.getPropertyValue(name).trim()]).filter(([, value]) => value)));
    if (sheet) sheet.disabled = false;
  }, []);
  return colours;
}

export { AdminErrorBoundary as ErrorBoundary };

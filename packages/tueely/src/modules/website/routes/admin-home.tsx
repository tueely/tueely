// The home page's admin: the first words and photo, the story, and which
// sections show in what order, with the page itself beside it.
import { useEffect, useRef, useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, PhotoField, SaveBar, useAdminWords, fillWords, wordsUnder } from "../../../admin/index.js";
import { formChecked, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { buttonClass, Field, IconArrowDown, IconArrowUp, IconButton, IconExternalLink, Input, TextArea } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { HERO_LAYOUTS, readHome, type HeroLayout, type HomeSection } from "../home.js";
import { WEBSITE_VOCABULARY } from "../index.js";

/** The module each section shows something from. The rest are the website's own. */
const SOURCES: Partial<Record<HomeSection, string>> = { featured: "catalog", services: "services", events: "events", reviews: "reviews", gallery: "gallery", blog: "blog", loyalty: "loyalty" };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, settings } = getTueely(context);
  const home = readHome(await settings.get("website.home"));
  return {
    hero: home.hero,
    story: home.story,
    sections: home.sections.map((section) => ({
      ...section,
      name: site.t(section.id === "today" ? "website.sections.today" : `website.home.${section.id}`),
      heading: section.id !== "today" && section.id !== "story",
      available: !SOURCES[section.id] || site.has(SOURCES[section.id]!),
    })),
    siteName: site.site.name,
    description: site.site.description ?? "",
    href: site.href("website.home"),
    tabs: websiteTabs(site, "website.adminHome"),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.hero.", "website.story.", "website.sections.", "website.preview."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const tueely = getTueely(context);
  const { site, settings, db } = tueely;
  const before = readHome(await settings.get("website.home"));
  const form = await request.formData();
  const photos = { hero: before.hero.photo, story1: before.story.photos[0]?.src ?? "", story2: before.story.photos[1]?.src ?? "" };
  const errors: Partial<Record<keyof typeof photos, string>> = {};
  for (const name of ["hero", "story1", "story2"] as const) {
    const read = await readImageField(tueely, form, name, photos[name] || null);
    if (read.ok) photos[name] = read.url ?? "";
    else errors[name] = photoProblem(tueely, read.problem);
  }
  if (Object.keys(errors).length > 0) return { ok: false as const, message: site.t("core.admin.checkMarked"), errors };

  const home = readHome({
    hero: { layout: formText(form, "layout", 10), sign: formText(form, "sign", 60), text: formText(form, "text", 300), photo: photos.hero, photoAlt: formText(form, "photoAlt", 200) },
    story: {
      title: formText(form, "storyTitle", 200),
      text: formText(form, "storyText", 2000),
      photos: [
        { src: photos.story1, alt: formText(form, "story1Alt", 200) },
        { src: photos.story2, alt: formText(form, "story2Alt", 200) },
      ],
      link: { label: formText(form, "linkLabel", 60), href: formText(form, "linkHref", 500) },
    },
    sections: form.getAll("section").map((id) => ({ id, on: formChecked(form, `show:${id}`), title: formText(form, `title:${id}`, 80) })),
  });
  await settings.set("website.home", home);
  await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.home") });
  return { ok: true as const, errors };
}

export default function AdminHomePage() {
  const { hero, story, sections: saved, siteName, description, href, tabs, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [sections, setSections] = useState(saved);
  const move = (id: string, by: -1 | 1) =>
    setSections((all) => {
      const at = all.findIndex((section) => section.id === id);
      // Over the ones that aren't listed, because their feature is off.
      let to = at + by;
      while (all[to] && !all[to]!.available) to += by;
      if (!all[to]) return all;
      const next = [...all];
      next.splice(to, 0, next.splice(at, 1)[0]!);
      return next;
    });
  const listed = sections.filter((section) => section.available);

  return (
    <AdminPage
      title={words["website.admin.home"]}
      description={words["website.admin.homeAbout"]}
      actions={
        <a href={href} className={buttonClass("secondary", "sm")}>
          <IconExternalLink className="size-4" />
          {words["website.admin.see"]}
        </a>
      }
    >
      <WebsiteTabs tabs={tabs} />
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <Form method="post" encType="multipart/form-data" className="grid gap-6">
        <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="grid gap-6">
            <AdminSection title={words["website.hero.title"]}>
              <div className="grid gap-6">
                <LayoutPicker chosen={hero.layout} words={words} />
                <Field label={words["website.hero.sign"]} hint={words["website.hero.signHint"]}>
                  {(ids) => <Input {...ids} name="sign" defaultValue={hero.sign} placeholder={siteName} maxLength={60} />}
                </Field>
                <Field label={words["website.hero.text"]} hint={words["website.hero.textHint"]}>
                  {(ids) => <TextArea {...ids} name="text" defaultValue={hero.text} placeholder={description} maxLength={300} rows={2} />}
                </Field>
                <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                  <PhotoField name="hero" label={words["website.hero.photo"]} current={hero.photo || null} {...(result?.errors.hero ? { error: result.errors.hero } : {})} />
                  <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                    {(ids) => <TextArea {...ids} name="photoAlt" defaultValue={hero.photoAlt} maxLength={200} rows={3} />}
                  </Field>
                </div>
              </div>
            </AdminSection>

            <AdminSection title={words["website.story.heading"]}>
              <div className="grid gap-5">
                <Field label={words["website.story.title"]} hint={words["website.story.titleHint"]}>
                  {(ids) => <TextArea {...ids} name="storyTitle" defaultValue={story.title} maxLength={200} rows={2} />}
                </Field>
                <Field label={words["website.story.text"]}>{(ids) => <TextArea {...ids} name="storyText" defaultValue={story.text} maxLength={2000} rows={5} />}</Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label={words["website.story.linkLabel"]}>{(ids) => <Input {...ids} name="linkLabel" defaultValue={story.link?.label ?? ""} maxLength={60} />}</Field>
                  <Field label={words["website.story.linkHref"]}>{(ids) => <Input {...ids} name="linkHref" defaultValue={story.link?.href ?? ""} placeholder="/about" maxLength={500} />}</Field>
                </div>
                <div className="grid gap-6 sm:grid-cols-2">
                  {(["story1", "story2"] as const).map((name, index) => (
                    <div key={name} className="grid content-start gap-4">
                      <PhotoField name={name} label={words[index === 0 ? "website.story.first" : "website.story.second"]} current={story.photos[index]?.src ?? null} shape="aspect-[4/5]" {...(result?.errors[name] ? { error: result.errors[name] } : {})} />
                      <Field label={word("core.photo.alt")}>{(ids) => <Input {...ids} name={`${name}Alt`} defaultValue={story.photos[index]?.alt ?? ""} maxLength={200} />}</Field>
                    </div>
                  ))}
                </div>
              </div>
            </AdminSection>

            <AdminSection title={words["website.sections.heading"]} description={words["website.sections.hint"]} flush>
              <ol>
                {sections.map((section) => {
                  const at = listed.indexOf(section);
                  return (
                    <li key={section.id} className={section.available ? "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3 last:border-0 sm:px-6" : "hidden"}>
                      <input type="hidden" name="section" value={section.id} />
                      <input
                        type="checkbox"
                        role="switch"
                        name={`show:${section.id}`}
                        value="1"
                        defaultChecked={section.on}
                        aria-label={fillWords(words["website.sections.show"], { name: section.name })}
                        className="switch-box"
                      />
                      <span className="min-w-40 flex-1">
                        {section.heading ? (
                          <Input
                            name={`title:${section.id}`}
                            defaultValue={section.title}
                            placeholder={section.name}
                            maxLength={80}
                            aria-label={fillWords(words["website.sections.title"], { name: section.name })}
                            className="placeholder:text-foreground!"
                          />
                        ) : (
                          <span className="px-3.5 text-[0.9375rem]">{section.name}</span>
                        )}
                      </span>
                      <span className="flex">
                        <IconButton aria-label={fillWords(word("core.admin.up"), { name: section.name })} disabled={at === 0} onClick={() => move(section.id, -1)}>
                          <IconArrowUp className="size-4" />
                        </IconButton>
                        <IconButton aria-label={fillWords(word("core.admin.down"), { name: section.name })} disabled={at === listed.length - 1} onClick={() => move(section.id, 1)}>
                          <IconArrowDown className="size-4" />
                        </IconButton>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </AdminSection>
          </div>
          <Preview href={href} title={words["website.preview.title"]} hint={words["website.preview.hint"]} saved={JSON.stringify([hero, story, saved])} />
        </div>
        <SaveBar />
      </Form>
    </AdminPage>
  );
}

/** A small drawing of each layout says more than its name. */
function LayoutPicker({ chosen, words }: { readonly chosen: HeroLayout; readonly words: Record<"website.hero.layout" | `website.hero.layout.${HeroLayout}`, string> }) {
  const line = "absolute rounded-[2px] bg-primary-foreground";
  const photo = "absolute rounded-[3px] bg-ink/45";
  const drawings: Record<HeroLayout, React.ReactNode> = {
    photo: (
      <>
        <span className={`${line} inset-x-[8%] top-[16%] h-[22%]`} />
        <span className={`${line} left-[8%] top-[58%] h-[6%] w-[22%]`} />
        <span className={`${photo} bottom-[-10%] right-[8%] h-[62%] w-[56%]`} />
      </>
    ),
    split: (
      <>
        <span className={`${line} left-[8%] top-[22%] h-[18%] w-[44%]`} />
        <span className={`${line} left-[8%] top-[46%] h-[18%] w-[34%]`} />
        <span className={`${line} left-[8%] top-[76%] h-[6%] w-[24%]`} />
        <span className={`${photo} inset-y-[12%] right-[8%] w-[32%]`} />
      </>
    ),
    sign: (
      <>
        <span className={`${line} inset-x-[8%] top-[22%] h-[36%]`} />
        <span className={`${line} left-[8%] top-[74%] h-[6%] w-[30%]`} />
      </>
    ),
  };
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{words["website.hero.layout"]}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {HERO_LAYOUTS.map((layout) => (
          <label
            key={layout}
            className="cursor-pointer overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border border-border text-sm font-semibold has-[:checked]:border-foreground has-[:checked]:ring-1 has-[:checked]:ring-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
          >
            <input type="radio" name="layout" value={layout} defaultChecked={layout === chosen} className="sr-only" />
            <span aria-hidden="true" className="relative block h-22 overflow-hidden bg-primary">
              {drawings[layout]}
            </span>
            <span className="block px-3 py-2.5">{words[`website.hero.layout.${layout}`]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The home page itself, made small. Loads again after each save. */
function Preview({ href, title, hint, saved }: { readonly href: string; readonly title: string; readonly hint: string; readonly saved: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const WIDTH = 1280;
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setScale((entry?.contentRect.width ?? 0) / WIDTH));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <section aria-label={title} className="sticky top-8 hidden 2xl:block">
      <h2 className="text-lg font-bold leading-snug">{title}</h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">{hint}</p>
      <div ref={box} className="h-[min(44rem,calc(100dvh-12rem))] overflow-hidden rounded-[1rem] border border-border bg-background">
        {scale > 0 ? <iframe key={saved} src={href} title={title} tabIndex={-1} className="origin-top-left border-0" style={{ width: WIDTH, height: `${100 / scale}%`, transform: `scale(${scale})` }} /> : null}
      </div>
    </section>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

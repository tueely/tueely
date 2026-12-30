// Pictures that aren't of one post: a poster for any page of the site, or a
// few words on their own. Under them, the short addresses to print on one.
import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { absoluteUrl, CORE_VOCABULARY, numberFormat, printedAddress, siteOrigin, type PictureView } from "../../core/index.js";
import { addShortAddress, formText, getTueely, listShortAddresses, logActivity, pageTitles, removeShortAddress, requireStaff, staffPictures } from "../../server/index.js";
import { Button, Field, Input, PictureButton, Select } from "../../ui/index.js";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, useAdminWords, wordsUnder } from "../parts.js";

/** In the list of pages, for an address that isn't one of them. */
const ELSEWHERE = "elsewhere";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "core.pictures");
  const { site, db } = getTueely(context);
  const [titles, addresses, pictureOf] = await Promise.all([pageTitles(site, db), listShortAddresses(db), staffPictures(context, request, staff)]);
  const origin = siteOrigin(site, request.url);
  // The menu's pages first, as they are there, then the others by name.
  const menu = new Map(site.nav.map((link, index) => [link.href, index]));
  const place = (path: string) => menu.get(path) ?? menu.size;
  const pages = [...titles]
    .filter(([path]) => path.startsWith("/") && !site.isOff(path))
    .map(([path, title]) => ({ path, title, url: absoluteUrl(origin, path) }))
    .sort((a, b) => place(a.path) - place(b.path) || a.title.localeCompare(b.title, site.site.locale));
  return {
    title: site.t("core.admin.pictures"),
    words: wordsUnder(site.t, CORE_VOCABULARY, "core.pictures."),
    home: printedAddress(origin),
    pages,
    /** What every picture made here starts from. */
    blank: pictureOf({ path: "/", title: site.t("core.pictures.words") }),
    addresses: addresses.map((address) => {
      const url = absoluteUrl(origin, `/${address.name}`);
      return {
        ...address,
        url,
        printed: printedAddress(url),
        leadsTo: titles.get(address.target) ?? printedAddress(address.target),
        used: address.visits === 0 ? site.t("core.pictures.unused") : address.visits === 1 ? site.t("core.pictures.usedOnce") : site.t("core.pictures.used", { count: numberFormat(site.site.locale).format(address.visits) }),
      };
    }),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.pictures");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "core", summary: site.t(key, { address: `/${name}` }) });
  if (formText(form, "intent", 10) === "remove") {
    const name = formText(form, "name", 60);
    await removeShortAddress(db, name);
    await log("core.activity.shortRemoved", name);
    return { ok: true as const };
  }
  const page = formText(form, "page", 500);
  const target = page === ELSEWHERE ? formText(form, "link", 500) : page;
  const title = page === ELSEWHERE ? "" : ((await pageTitles(site, db)).get(page) ?? "");
  const added = await addShortAddress(tueely, { name: formText(form, "name", 120), target, title });
  const address = printedAddress(absoluteUrl(siteOrigin(site, request.url), `/${added.name}`));
  if (!added.ok) return { ok: false as const, field: added.problem === "path" || added.problem === "testSite" ? "link" : "name", message: site.t(`core.pictures.problem.${added.problem}`, { address }) };
  await log("core.activity.short", added.name);
  return { ok: true as const, message: site.t("core.pictures.added", { address }) };
}

export default function PicturesPage() {
  const { title, words: w, pages, blank, addresses, home } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const busy = useNavigation().state !== "idle";
  const [path, setPath] = useState("");
  const [target, setTarget] = useState(pages[0]?.path ?? ELSEWHERE);
  const page = pages.find((entry) => entry.path === path);
  const picture: PictureView = page ? { ...blank, title: page.title, page: page.url } : blank;
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  const choices = pages.map((entry) => (
    <option key={entry.path} value={entry.path}>
      {entry.title}
    </option>
  ));

  return (
    <AdminPage title={title} description={w["core.pictures.intro"]}>
      <ActionNotice result={result?.ok ? result : null} saved={word("core.admin.saved")} />
      <AdminSection>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={w["core.pictures.page"]} className="w-full max-w-md sm:flex-1">
            {(ids) => (
              <Select {...ids} value={path} onChange={(event) => setPath(event.target.value)}>
                <option value="">{w["core.pictures.nothing"]}</option>
                {choices}
              </Select>
            )}
          </Field>
          <PictureButton key={path} picture={picture} tone="primary" />
        </div>
      </AdminSection>

      <AdminSection title={w["core.pictures.short"]} description={w["core.pictures.shortAbout"]} flush>
        {addresses.length > 0 ? (
          <ul className="border-b border-border">
            {addresses.map((address) => (
              <li key={address.name} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border px-5 py-4 last:border-0 sm:px-6">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="break-words font-semibold">
                    <a href={address.url} target="_blank" rel="noreferrer" className="tap-box underline-offset-4 hover:underline">
                      {address.printed}
                    </a>
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    <span className="break-words">{address.leadsTo}</span>
                    <span className="type-figures">{address.used}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <PictureButton picture={{ ...blank, title: address.title, page: address.url, desk: blank.desk && { ...blank.desk, shortens: false } }} tone="secondary" size="sm" />
                  <ActionButton tone="ghost" className="text-danger" fields={{ intent: "remove", name: address.name }} confirm={fillWords(w["core.pictures.removeConfirm"], { address: address.printed })}>
                    {word("core.admin.remove")}
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <Form method="post" key={addresses.length} className="grid items-start gap-4 p-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <input type="hidden" name="intent" value="add" />
          <Field label={w["core.pictures.name"]} {...(addresses.length === 0 ? { hint: w["core.pictures.shortNone"] } : {})} {...errorFor("name")}>
            {(ids) => (
              <span className="flex items-center rounded-[min(var(--radius-control),0.875rem)] border border-border bg-card pl-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
                <span className="max-w-[60%] truncate text-[0.9375rem] text-muted-foreground">{home}</span>
                <span className="text-muted-foreground">/</span>
                <input {...ids} name="name" required maxLength={60} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-base outline-none sm:text-[0.9375rem]" />
              </span>
            )}
          </Field>
          <div className="grid gap-4">
            <Field label={w["core.pictures.leadsTo"]}>
              {(ids) => (
                <Select {...ids} name="page" value={target} onChange={(event) => setTarget(event.target.value)}>
                  {choices}
                  <option value={ELSEWHERE}>{w["core.pictures.elsewhere"]}</option>
                </Select>
              )}
            </Field>
            {target === ELSEWHERE ? (
              <Field label={w["core.pictures.link"]} {...errorFor("link")}>
                {(ids) => <Input {...ids} name="link" required placeholder="https://" maxLength={500} />}
              </Field>
            ) : null}
          </div>
          <Button tone="secondary" disabled={busy} className="lg:mt-[1.625rem]">
            {w["core.pictures.add"]}
          </Button>
        </Form>
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

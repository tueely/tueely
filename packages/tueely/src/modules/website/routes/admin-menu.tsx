// The links at the top and the foot of every page: which, where, in what order.
import { useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { listFormat } from "../../../core/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, SaveBar, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { IconArrowDown, IconArrowUp, IconButton, Input, Select } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { arrangeMenu, MENU_PLACES, readButtons, readMenu } from "../menu.js";
import { allLinks, usualButtons } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, settings } = getTueely(context);
  const usual = listFormat(site.site.locale, { type: "conjunction" }).format((await usualButtons(context)).slice(0, 2).map((action) => `“${action.label}”`));
  return {
    links: arrangeMenu(await allLinks(context), await settings.get("website.menu")),
    buttons: readButtons(await settings.get("website.buttons")),
    usual: usual ? site.t("website.menu.buttonsUsual", { buttons: usual }) : site.t("website.menu.buttonsNone"),
    tabs: websiteTabs(site, "website.adminMenu"),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.menu."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const { site, settings, db } = getTueely(context);
  const form = await request.formData();
  const places = form.getAll("place");
  await settings.set("website.buttons", readButtons([1, 2].map((number) => ({ label: formText(form, `label${number}`, 30), href: formText(form, `href${number}`, 500) }))));
  await settings.set("website.menu", readMenu(form.getAll("href").map((href, index) => ({ href, place: places[index] }))));
  await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.menu") });
  return { ok: true as const };
}

export default function AdminMenuPage() {
  const { links: saved, buttons, usual, tabs, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [links, setLinks] = useState(saved);
  const move = (at: number, by: -1 | 1) =>
    setLinks((all) => {
      const next = [...all];
      next.splice(at + by, 0, next.splice(at, 1)[0]!);
      return next;
    });
  return (
    <AdminPage title={words["website.admin.menu"]} description={words["website.admin.menuAbout"]}>
      <WebsiteTabs tabs={tabs} />
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <Form method="post" className="grid gap-6">
        <AdminSection title={words["website.menu.buttons"]} description={`${words["website.menu.buttonsAbout"]} ${usual}`} className="max-w-3xl">
          <datalist id="menu-links">
            {links.map((link) => (
              <option key={link.href} value={link.href}>
                {link.label}
              </option>
            ))}
          </datalist>
          <div className="grid gap-4">
            {(["first", "second"] as const).map((key, index) => (
              <fieldset key={key} className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center">
                <legend className="sr-only">{words[`website.menu.${key}`]}</legend>
                <span aria-hidden="true" className="text-sm font-semibold">
                  {words[`website.menu.${key}`]}
                </span>
                <Input name={`label${index + 1}`} defaultValue={buttons[index]?.label ?? ""} maxLength={30} aria-label={words["website.menu.buttonLabel"]} placeholder={words["website.menu.buttonLabel"]} />
                <Input name={`href${index + 1}`} defaultValue={buttons[index]?.href ?? ""} maxLength={500} list="menu-links" aria-label={words["website.menu.buttonHref"]} placeholder={words["website.menu.buttonHref"]} />
              </fieldset>
            ))}
          </div>
        </AdminSection>
        <AdminSection flush title={words["website.menu.links"]} description={words["website.menu.intro"]} className="max-w-3xl">
          <ol>
            {links.map((link, index) => (
              <li key={link.href} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3 last:border-0 sm:px-6">
                <input type="hidden" name="href" value={link.href} />
                <span className={`min-w-40 flex-1 ${link.place === "hidden" ? "opacity-50" : ""}`}>
                  <span className="block font-semibold">{link.label}</span>
                  <span className="block text-sm text-muted-foreground">{link.href}</span>
                </span>
                <Select
                  name="place"
                  value={link.place}
                  aria-label={`${words["website.menu.place"]}: ${link.label}`}
                  onChange={(event) => setLinks((all) => all.map((entry) => (entry.href === link.href ? { ...entry, place: event.target.value as (typeof MENU_PLACES)[number] } : entry)))}
                  className="w-44!"
                >
                  {MENU_PLACES.map((place) => (
                    <option key={place} value={place}>
                      {words[`website.menu.place.${place}`]}
                    </option>
                  ))}
                </Select>
                <span className="flex">
                  <IconButton aria-label={fillWords(word("core.admin.up"), { name: link.label })} disabled={index === 0} onClick={() => move(index, -1)}>
                    <IconArrowUp className="size-4" />
                  </IconButton>
                  <IconButton aria-label={fillWords(word("core.admin.down"), { name: link.label })} disabled={index === links.length - 1} onClick={() => move(index, 1)}>
                    <IconArrowDown className="size-4" />
                  </IconButton>
                </span>
              </li>
            ))}
          </ol>
        </AdminSection>
        <SaveBar />
      </Form>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

// The links at the top and the foot of every page: which, where, in what order.
import { useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, fillWords, SaveBar, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { IconArrowDown, IconArrowUp, IconButton, Select } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { arrangeMenu, MENU_PLACES, readMenu } from "../menu.js";
import { allLinks } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, settings } = getTueely(context);
  return {
    links: arrangeMenu(await allLinks(context), await settings.get("website.menu")),
    tabs: websiteTabs(site, "website.adminMenu"),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.menu."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const { site, settings, db } = getTueely(context);
  const form = await request.formData();
  const places = form.getAll("place");
  await settings.set("website.menu", readMenu(form.getAll("href").map((href, index) => ({ href, place: places[index] }))));
  await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.menu") });
  return { ok: true as const };
}

export default function AdminMenuPage() {
  const { links: saved, tabs, words } = useLoaderData<typeof loader>();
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
    <AdminPage title={words["website.admin.menu"]} description={words["website.menu.intro"]}>
      <WebsiteTabs tabs={tabs} />
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <Form method="post" className="grid gap-6">
        <AdminSection flush className="max-w-3xl">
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

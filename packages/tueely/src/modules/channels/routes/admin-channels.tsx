// The pages with posts on them, in the order people see them, and where
// posts come from.
import { Form, Link, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, MoveButtons, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { numberFormat, siteOrigin } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, Field, Input } from "../../../ui/index.js";
import { FOR_QUOTES, TelegramCard, YouTubeCard } from "../connect.js";
import { CHANNELS_VOCABULARY } from "../index.js";
import { LOOKS } from "../kinds.js";
import { Chosen } from "../playlist-editor.js";
import { addPage, getPage, getSource, listPages, listPlaylists, listSources, movePage } from "../posts.js";
import { addingAddress, connectedBot, connectTelegram, dropSource, putOnSite, telegramToken } from "../telegram.js";
import { Cover } from "../ui.js";
import { pageView } from "../views.js";
import { connectYouTube, findYouTube, readYouTube, refreshYouTube } from "../youtube.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "channels.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  tueely.waitUntil(refreshYouTube(tueely));
  const [pages, playlists, found, bot] = await Promise.all([listPages(db, { all: true }), listPlaylists(db, { all: true }), listSources(db, null), connectedBot(tueely)]);
  const listsOf = (page: string) => {
    const count = playlists.filter((list) => list.parent?.id === page).length;
    return count === 0 ? "" : count === 1 ? site.t("channels.playlistsOne") : site.t("channels.playlistsCount", { count: numberFormat(site.site.locale).format(count) });
  };
  return {
    words: wordsUnder(site.t, CHANNELS_VOCABULARY, "channels.admin.", "channels.field.look", "channels.telegram.", "channels.youtube.") as Readonly<Record<string, string>>,
    pages: pages.map((page) => ({
      ...pageView(site, page),
      size: [pageView(site, page).size, listsOf(page.id)].filter(Boolean).join(", "),
      href: site.href("channels.adminPage", { id: page.id }),
      shown: page.shown === "all" ? null : site.t(`channels.admin.shown.${page.shown}`),
      waiting: page.waiting > 0 ? site.t("channels.admin.waitingCount", { count: page.waiting }) : null,
    })),
    telegram: {
      hasToken: telegramToken(tueely) !== null,
      bot: bot ? `@${bot.name}` : null,
      add: bot ? { channel: addingAddress(bot, "channel"), group: addingAddress(bot, "group") } : null,
      found: found.filter((source) => source.kind !== "person").map((source) => ({ id: source.id, title: source.title, kind: source.kind })),
    },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "channels.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const id = formText(form, "id", 60);
  const log = (key: string, values: Record<string, string>) => logActivity(db, { actor: staff.name, module: "channels", summary: site.t(`channels.activity.${key}`, values) });
  const refuse = (message: string, field: string | null = null) => ({ ok: false as const, field, message });
  switch (formText(form, "intent", 10)) {
    case "move":
      await movePage(db, id, formText(form, "by", 3) === "-1" ? -1 : 1);
      return null;
    case "connect": {
      const connected = await connectTelegram(tueely, siteOrigin(site, request.url));
      return connected.ok ? { ok: true as const, message: site.t("channels.telegram.checked") } : refuse(site.t("channels.telegram.failed", { why: connected.why }));
    }
    case "put": {
      const source = await getSource(db, id);
      const where = formText(form, "page", 40);
      const to = where === FOR_QUOTES ? await putOnSite(tueely, id, null, "quotes") : await putOnSite(tueely, id, where || null);
      const page = to ? await getPage(db, { id: to }) : null;
      if (!source || !page) return null;
      await log("connected", { chat: source.title, name: page.title });
      throw redirect(site.href("channels.adminPage", { id: page.id }));
    }
    case "leave":
      await dropSource(tueely, id);
      return null;
    case "youtube": {
      const address = formText(form, "address", 300);
      const found = await findYouTube(address);
      const list = found ? await readYouTube(found) : null;
      if (!found || !list || list === "gone") return refuse(site.t("channels.youtube.failed"), "youtube");
      const page = await addPage(db, list.title);
      if (!page) return refuse(site.t("channels.youtube.failed"), "youtube");
      await connectYouTube(db, page, found);
      await log("connected", { chat: `YouTube: ${list.title}`, name: list.title });
      throw redirect(site.href("channels.adminPage", { id: page }));
    }
  }
  const title = formText(form, "title", 120);
  const added = await addPage(db, title, { look: LOOKS.find((look) => look === formText(form, "look", 10)) ?? "posts" });
  if (!added) return refuse(site.t("channels.problem.title"), "title");
  await log("added", { name: title });
  throw redirect(site.href("channels.adminPage", { id: added }));
}

export default function AdminChannels() {
  const { pages, telegram, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const wrong = result && !result.ok ? result : null;
  const errorFor = (field: string) => (wrong?.field === field ? wrong.message : undefined);
  const nameError = errorFor("title");
  return (
    <AdminPage title={w["channels.admin.title"]!} description={w["channels.admin.about"]}>
      <ActionNotice result={wrong?.field ? null : (result ?? null)} saved={word("core.admin.saved")} />
      {pages.length === 0 ? (
        <AdminSection flush>
          <EmptyState>{w["channels.admin.none"]}</EmptyState>
        </AdminSection>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {pages.map((page, index) => (
            <li key={page.id} className="group relative flex gap-4 rounded-[min(var(--radius-card),0.875rem)] border border-border bg-card p-3.5">
              <Cover of={page.image ? { ...page, image: { ...page.image, alt: "" } } : page} className={`w-28 shrink-0 self-start ${page.shown ? "opacity-40" : ""}`} />
              <div className="flex min-w-0 flex-1 flex-col">
                <Link to={page.href} dir="auto" className="line-clamp-2 font-bold leading-snug underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {page.title}
                </Link>
                <p className="mt-1 text-sm leading-snug text-muted-foreground">{page.size}</p>
                {page.latest ? <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{page.latest}</p> : null}
                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <p className="flex flex-wrap gap-1.5 pb-1.5">
                    {page.shown ? <Badge>{page.shown}</Badge> : null}
                    {page.waiting ? <Badge tone="primary">{page.waiting}</Badge> : null}
                  </p>
                  <div className="relative z-10 -mb-1.5 -mr-1.5">
                    <MoveButtons across id={page.id} name={page.title} first={index === 0} last={index === pages.length - 1} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TelegramCard telegram={telegram} pages={pages.map((page) => ({ id: page.id, title: page.title }))} words={w} />
        <div className="grid gap-6">
          <YouTubeCard error={errorFor("youtube")} words={w} />
          <AdminSection title={w["channels.admin.own"]!} description={w["channels.admin.ownAbout"]}>
            <Form method="post" className="grid gap-4">
              <Field label={w["channels.admin.ownName"]!} {...(nameError ? { error: nameError } : {})}>
                {(ids) => <Input {...ids} name="title" required maxLength={120} dir="auto" />}
              </Field>
              <Chosen name="look" label={w["channels.field.look"]!} value="posts" options={LOOKS.map((look) => [look, w[`channels.field.look.${look}`]!])} />
              <div>
                <Button type="submit" tone="secondary">
                  {w["channels.admin.add"]}
                </Button>
              </div>
            </Form>
          </AdminSection>
        </div>
      </div>
    </AdminPage>
  );
}

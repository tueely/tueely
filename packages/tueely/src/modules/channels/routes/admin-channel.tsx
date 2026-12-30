// One page of posts: what's on it, what it says about itself, its playlists,
// and the channels that bring posts to it. A playlist has the same address,
// and an editor of its own.
import { useEffect, useState, type ReactNode } from "react";
import { Form, redirect, useActionData, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import {
  ActionButton,
  ActionNotice,
  AdminErrorBoundary,
  AdminPage,
  AdminSection,
  DragHandle,
  EditingLock,
  FileField,
  fillWords,
  MarkdownEditor,
  PhotoField,
  soundLength,
  UnsavedGuard,
  useAdminWords,
  wordsUnder,
} from "../../../admin/index.js";
import { formatDate, formatTime, localDate, markdownText, numberFormat, parseJson, readEmbed, siteOrigin, WEEKDAYS, weekdayName } from "../../../core/index.js";
import {
  deleteUpload,
  editing,
  editingProblem,
  formChecked,
  formInteger,
  formText,
  getTueely,
  logActivity,
  photoProblem,
  readFileField,
  readImageField,
  requireStaff,
  staffPictures,
  takesBigFiles,
  type TueelyServerContext,
} from "../../../server/index.js";
import { Badge, Button, buttonClass, Checkbox, Field, IconChevronDown, IconExternalLink, IconPlus, Input, Pager, PictureButton, Switch, TextArea } from "../../../ui/index.js";
import { SourcesCard, TelegramCard, YouTubeCard } from "../connect.js";
import { CHANNELS_VOCABULARY } from "../index.js";
import { LOOKS, SHOWN, SORTS, TAKES, type ChannelShown, type ChannelSort } from "../kinds.js";
import { addPlaylist, arrange, playlistsOf, setMakesLists, setPlaylists } from "../lists.js";
import { Arrows, useOrdered } from "../ordered.js";
import { changePlaylist, onlyThereText, playlistContents, playlistRows } from "../playlist-admin.js";
import { Chosen, PlaylistEditor, PlaylistsCard } from "../playlist-editor.js";
import {
  addPost,
  deletePage,
  deletePost,
  getPage,
  getPost,
  getSource,
  listPosts,
  listSources,
  longDay,
  movePage,
  orderPosts,
  savePage,
  savePost,
  showPost,
  showWaiting,
  titleFromFile,
  type ChannelPage,
  type ChannelPost,
  type ChannelSource,
} from "../posts.js";
import { asWritten } from "../quotes.js";
import { TimesCard } from "../times-card.js";
import { followAgain, hideNews, listTimes, readTimes, saveTimes } from "../times.js";
import { addingAddress, clearLive, connectedBot, connectTelegram, disconnect, dropSource, forwardingAddress, putOnSite, saveSource, telegramToken } from "../telegram.js";
import { Uploads } from "../uploads.js";
import { channelPicture, liveViews, pageHref, postView } from "../views.js";
import { sayingPicture, sayingView } from "../wall.js";
import { breakSince, readWeek } from "../week.js";
import { WriteQuote } from "../write-quote.js";
import { connectYouTube, nameAt, refreshYouTube } from "../youtube.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "page-form";
/** How many posts are listed at once. Those in an order of the owner's own are all there, to be moved. */
const LISTED = 40;
const ORDERED = 500;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "channels.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const page = await getPage(db, { id: params.id ?? "" });
  if (!page) throw new Response(site.t("channels.notFound"), { status: 404 });
  const every = {
    page,
    lock: editing("channels.adminPage", page.id),
    address: page.shown === "none" ? null : pageHref(site, page),
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, CHANNELS_VOCABULARY, "channels.admin.", "channels.field.", "channels.telegram.", "channels.youtube.", "channels.source.", "channels.times.", "channels.allPlaylists") } as Readonly<Record<string, string>>,
  };
  if (page.parent) return { ...every, back: { href: site.href("channels.adminPage", { id: page.parent.id }), label: page.parent.title }, contents: await playlistContents(tueely, page) };
  tueely.waitUntil(refreshYouTube(tueely));
  const asked = Math.max(1, Math.trunc(Number(new URL(request.url).searchParams.get("page") ?? "1")) || 1);
  const size = page.sort === "order" ? ORDERED : LISTED;
  const [{ posts, total }, sources, found, bot, lists] = await Promise.all([
    listPosts(db, page, { all: true, limit: size, offset: (asked - 1) * size }),
    listSources(db, page.id),
    listSources(db, null),
    connectedBot(tueely),
    playlistRows(tueely, page),
  ]);
  const listsOf = lists.length > 0 ? await playlistsOf(db, posts.map((post) => post.id), { all: true }) : new Map<string, readonly { readonly id: string; readonly title: string }[]>();
  const pages = Math.max(1, Math.ceil(total / size));
  const here = site.href("channels.adminPage", { id: page.id });
  const live = (source: ChannelSource) => liveViews(site, [page], [source])[0]?.text ?? null;
  const number = numberFormat(site.site.locale);
  const pictureOf = await staffPictures(context, request, staff);
  return {
    ...every,
    contents: null,
    lists,
    times: await timesView(tueely, page, sources),
    posts: posts.map((post) => {
      const view = postView(site, page, post);
      const sound = post.files.find((file) => file.kind === "sound");
      const listed = listsOf.get(post.id) ?? [];
      const saying = page.look === "quotes" && (post.kind === "text" || post.kind === "photo") ? sayingView(site, page, post) : null;
      return {
        id: post.id,
        kind: post.kind,
        name: view.name,
        title: post.title,
        text: post.text,
        credit: post.credit,
        tags: post.tags.join(", "),
        day: localDate(Date.parse(post.postedAt), site.site.timezone),
        linkUrl: post.linkUrl,
        isVisible: post.isVisible,
        isWaiting: post.isWaiting,
        length: view.length,
        about: aboutPost(view.name, post, [
          // A playlist says it's a recording, and is what people look for.
          ...(listed.length > 0 ? listed.map((list) => list.title) : [saying?.by.replace(/\s*\n\s*/g, ", ") || site.t(`channels.admin.kind.${post.kind}`)]),
          longDay(site, post.postedAt),
          post.plays === 0 ? "" : post.plays === 1 ? site.t("channels.admin.playsOne") : site.t("channels.admin.plays", { count: number.format(post.plays) }),
          onlyThereText(site, view),
        ]),
        picture: view.photos[0]?.small ?? view.videos[0]?.poster ?? view.link?.embed?.poster ?? null,
        // Hidden ones can't be played from here: their files aren't given to anyone.
        plays: sound && post.isVisible ? (view.play?.src ?? null) : null,
        lists: listed.map((list) => list.id),
        /** A recording that's this site's own file, which can be changed for another. */
        file: sound && !sound.telegramId ? { url: sound.url } : null,
        href: post.isVisible && page.shown !== "none" ? view.href : null,
        poster: pictureOf(saying ? sayingPicture(site, page, saying) : channelPicture(view)),
      };
    }),
    pager: {
      previous: asked > 1 ? { href: `${here}?page=${asked - 1}`, label: site.t("channels.admin.newer") } : null,
      next: asked < pages ? { href: `${here}?page=${asked + 1}`, label: site.t("channels.admin.older") } : null,
      label: site.t("channels.admin.pageOf", { page: asked, pages }),
    },
    sources: sources.map((source) => ({
      id: source.id,
      service: source.service,
      title: source.title,
      kind: source.kind,
      showsAtOnce: source.showsAtOnce,
      takes: source.takes as readonly string[],
      isThere: source.isThere,
      isNew: !source.isThere && source.lastAt === null,
      last: source.lastAt ? site.t("channels.source.last", { date: longDay(site, source.lastAt) }) : site.t("channels.source.lastNone"),
      live: live(source),
      isLost: source.service === "telegram" && source.kind !== "person" && source.username === null && page.joinUrl === null && page.shown !== "none",
    })),
    telegram: {
      hasToken: telegramToken(tueely) !== null,
      bot: bot ? `@${bot.name}` : null,
      add: bot ? { channel: addingAddress(bot, "channel"), group: addingAddress(bot, "group") } : null,
      found: found.filter((source) => source.kind !== "person").map((source) => ({ id: source.id, title: source.title, kind: source.kind })),
    },
    forward: bot ? await forwardingAddress(tueely, bot, page.id) : null,
    takesBig: takesBigFiles(tueely),
    back: { href: site.href("channels.admin"), label: site.t("channels.admin.back") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "channels.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const refuse = (message: string, field: string | null = null, post: string | null = null) => ({ ok: false as const, field, post, message });
  const page = await getPage(db, { id: params.id ?? "" });
  if (!page) return refuse(site.t("channels.notFound"));
  const isFree = () => editingProblem(tueely, form, editing("channels.adminPage", page.id));
  if (page.parent) return changePlaylist(tueely, staff.name, page, form, isFree);
  const id = formText(form, "id", 60);
  const log = (key: string, values: Record<string, string>) => logActivity(db, { actor: staff.name, module: "channels", summary: site.t(`channels.activity.${key}`, values) });
  const nameOf = (post: ChannelPost) => postView(site, page, post).name;
  const tags = () => formText(form, "tags", 400).split(/[,،]/).map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean);

  switch (formText(form, "intent", 12)) {
    case "write": {
      const image = await readImageField(tueely, form, "image", null);
      if (!image.ok) return refuse(photoProblem(tueely, image.problem), "quotePicture");
      const text = asWritten(formText(form, "text", 20_000));
      if (!text && !image.url) return refuse(site.t("channels.problem.quote"), "quote");
      const added = await addPost(db, page.id, { kind: image.url ? "photo" : "text", text, tags: tags(), ...(image.url ? { files: [{ kind: "photo", url: image.url }] } : {}) });
      if (!added) {
        // Its picture was kept before anyone could tell.
        await deleteUpload(tueely, image.url);
        return refuse(site.t("channels.problem.same"), "quote");
      }
      const post = await getPost(db, { id: added });
      if (post) await log("post", { name: nameOf(post), page: page.title });
      return { ok: true as const };
    }
    case "upload": {
      const file = formText(form, "name", 200);
      const url = formText(form, "url", 1000);
      const title = titleFromFile(file);
      const added = await addPost(db, page.id, { kind: "sound", title, files: [{ kind: "sound", url, name: file, contentType: formText(form, "type", 60), size: formInteger(form, "size"), seconds: formInteger(form, "seconds") }] });
      if (!added) return refuse(site.t("channels.problem.link"), "link");
      await arrange(db, page.id, [added]);
      await log("post", { name: title, page: page.title });
      return { ok: true as const };
    }
    case "link": {
      const url = formText(form, "url", 1000);
      if (!/^https:\/\/\S+$/.test(url)) return refuse(site.t("channels.problem.link"), "link");
      const isSound = /\.(mp3|m4a|aac|ogg|oga|opus|wav)(?:[?#]|$)/i.test(url);
      const title = formText(form, "title", 200) || (await nameAt(url)) || (isSound ? titleFromFile(url.split(/[?#]/)[0]!) : "");
      const added = await addPost(db, page.id, isSound ? { kind: "sound", title, files: [{ kind: "sound", url }] } : { kind: readEmbed(url)?.kind === "video" ? "video" : "link", title, linkUrl: url });
      if (!added) return refuse(site.t("channels.problem.link"), "link");
      await arrange(db, page.id, [added]);
      await log("post", { name: title || url, page: page.title });
      return { ok: true as const };
    }
    case "post": {
      const file = await readFileField(tueely, form, "file");
      if (!file.ok) return refuse(site.t("channels.problem.link"), "file", id);
      const title = formText(form, "title", 200);
      const saved = await savePost(tueely, id, {
        title,
        text: page.look === "quotes" ? asWritten(formText(form, "text", 20_000)) : formText(form, "text", 20_000),
        credit: formText(form, "credit", 120),
        tags: tags(),
        day: formText(form, "day", 10),
        linkUrl: formText(form, "link", 1000) || null,
        isVisible: formChecked(form, "visible"),
        sound: { url: file.url, contentType: formText(form, "fileType", 60), size: formInteger(form, "fileSize"), seconds: formInteger(form, "fileSeconds") },
      });
      if (!saved.ok) return refuse(site.t(`channels.problem.${saved.problem}`), saved.problem, id);
      // What was chosen here first: another name can bring it to one more, or take it out of one.
      if (form.has("hasLists")) await setPlaylists(db, id, form.getAll("lists").map(String));
      await arrange(db, page.id, [id]);
      const post = await getPost(db, { id });
      await log("postSaved", { name: post ? nameOf(post) : title });
      return { ok: true as const };
    }
    case "show":
      await showPost(db, id, formText(form, "on", 1) === "1");
      return null;
    case "showAll":
      await showWaiting(db, page.id);
      return null;
    case "order":
      await orderPosts(db, page, formText(form, "ids", 200_000).split(","));
      return null;
    case "remove": {
      const post = await getPost(db, { id });
      await deletePost(tueely, id);
      if (post) await log("postDeleted", { name: nameOf(post) });
      return null;
    }
    case "list": {
      const title = formText(form, "title", 120);
      const added = await addPlaylist(db, page.id, title);
      if (!added) return refuse(site.t("channels.problem.title"), "list");
      await log("listAdded", { name: title });
      throw redirect(site.href("channels.adminPage", { id: added }));
    }
    case "makes":
      await setMakesLists(db, page.id, formText(form, "on", 1) === "1");
      return null;
    case "move":
      await movePage(db, id, formText(form, "by", 3) === "-1" ? -1 : 1);
      return null;
    case "connect": {
      const connected = await connectTelegram(tueely, siteOrigin(site, request.url));
      return connected.ok ? { ok: true as const, message: site.t("channels.telegram.checked") } : refuse(site.t("channels.telegram.failed", { why: connected.why }));
    }
    case "put": {
      const source = await getSource(db, id);
      if (source && (await putOnSite(tueely, id, page.id))) await log("connected", { chat: source.title, name: page.title });
      return null;
    }
    case "leave":
      await dropSource(tueely, id);
      return null;
    case "youtube": {
      const connected = await connectYouTube(db, page.id, formText(form, "address", 300));
      if (!connected.ok) return refuse(site.t("channels.youtube.failed"), "youtube");
      await log("connected", { chat: `YouTube: ${connected.title}`, name: page.title });
      return null;
    }
    case "source": {
      const takes = form.getAll("takes").map(String);
      const source = await getSource(db, id);
      await saveSource(db, id, { showsAtOnce: formChecked(form, "shows"), takes: source?.service === "youtube" ? ["video"] : TAKES.filter((kind) => takes.includes(kind)) });
      return null;
    }
    case "over":
      await clearLive(db, id);
      return null;
    case "follow":
      await followAgain(db, site.site, page.id);
      await log("saved", { name: page.title });
      return { ok: true as const };
    case "news":
      await hideNews(db, id);
      return null;
    case "off": {
      const source = await getSource(db, id);
      await disconnect(db, id);
      if (source) await log("disconnected", { chat: source.title });
      return null;
    }
    case "delete":
      await deletePage(tueely, page.id);
      await log("deleted", { name: page.title });
      throw redirect(site.href("channels.admin"));
  }

  const problem = await isFree();
  if (problem) return refuse(problem);
  const before = (await listTimes(db, [page.id])).get(page.id)!;
  const times = form.has("times") ? readTimes(parseJson(formText(form, "times", 60_000))) : before.times;
  if (!times) return refuse(site.t("channels.problem.times"), "times");
  const image = await readImageField(tueely, form, "image", page.imageUrl);
  if (!image.ok) return refuse(photoProblem(tueely, image.problem), "picture");
  const title = formText(form, "title", 120);
  const sort = formText(form, "sort", 10);
  const shown = formText(form, "shown", 10);
  const saved = await savePage(db, page.id, {
    title,
    slug: formText(form, "slug", 60),
    text: formText(form, "text", 2000),
    credit: formText(form, "credit", 120),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 300),
    joinUrl: formText(form, "join", 300) || null,
    sort: SORTS.includes(sort as ChannelSort) ? (sort as ChannelSort) : "newest",
    shown: SHOWN.includes(shown as ChannelShown) ? (shown as ChannelShown) : "none",
    look: LOOKS.find((look) => look === formText(form, "look", 10)) ?? page.look,
    canSave: formChecked(form, "canSave"),
    makesLists: page.makesLists,
    names: page.names,
  });
  if (saved !== "ok") return refuse(site.t(`channels.problem.${saved}`), saved);
  // Until there's a time there's nothing else to say about them, and nothing in the form.
  const hasMore = form.has("times") && before.times.length > 0;
  await saveTimes(db, page.id, { times, from: hasMore ? formText(form, "timesFrom", 10) : before.from, showsNews: hasMore ? formChecked(form, "showsNews") : before.showsNews });
  await log("saved", { name: title });
  return { ok: true as const };
}

/** When it's live, for its card. */
async function timesView(tueely: TueelyServerContext, page: ChannelPage, sources: readonly ChannelSource[]) {
  const { db, site } = tueely;
  const { times, program, follows, from, showsNews } = (await listTimes(db, [page.id])).get(page.id)!;
  const week = times.length > 0 ? await readWeek(db, site, { page }) : null;
  const [news] = week?.news ?? [];
  const last = times.length > 0 ? breakSince({ program, from }, sources, site.site, Date.now()) : null;
  const on = program ? longDay(site, program.at) : "";
  return {
    times,
    about: times.length > 0 ? site.t(follows && program ? "channels.times.read" : "channels.times.own", { date: on }) : site.t(program ? "channels.times.held" : "channels.times.none", { date: on }),
    canFollow: program !== null && (!follows || times.length === 0),
    from: from ?? "",
    showsNews,
    news: news ? { id: news.id, when: `${news.day}, ${news.posted.charAt(0).toLocaleLowerCase()}${news.posted.slice(1)}`, text: markdownText(news.text) } : null,
    since: last ? site.t("channels.times.since", { date: formatDate(last, site.site.locale) }) : null,
    href: times.length > 0 && page.shown === "all" ? site.href("channels.live") : null,
    days: WEEKDAYS.map((day) => weekdayName(day, site.site.locale)),
    said: times.map((time) => formatTime(time.startsAt, site.site.locale)),
  };
}

/** Under its name. A photo without words is called what this would say, so that one's topics are here. */
function aboutPost(name: string, { tags }: Pick<ChannelPost, "tags">, said: readonly string[]): string {
  const about = said.filter(Boolean).join(", ");
  return about === name ? tags.join(", ") : about;
}

type Loaded = Awaited<ReturnType<typeof loader>>;
type PageLoaded = Extract<Loaded, { readonly contents: null }>;
type PlaylistLoaded = Exclude<Loaded, PageLoaded>;
type Post = PageLoaded["posts"][number];
type Words = Readonly<Record<string, string>>;

export default function AdminChannel() {
  const loaded = useLoaderData<typeof loader>();
  // With a key: going from a page to one of its playlists begins afresh.
  return loaded.contents ? <Playlist key={loaded.page.id} loaded={loaded} /> : <Channel key={loaded.page.id} loaded={loaded} />;
}

function SeeIt({ address, words: w }: { readonly address: string | null; readonly words: Words }) {
  return address ? (
    <a href={address} className={buttonClass("secondary", "sm")}>
      <IconExternalLink className="size-4" />
      {w["channels.admin.see"]}
    </a>
  ) : null;
}

function Playlist({ loaded: { page, contents, lock, address, back, words: w } }: { readonly loaded: PlaylistLoaded }) {
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  return (
    <AdminPage title={page.title} back={back} actions={<SeeIt address={address} words={w} />}>
      <ActionNotice result={result ?? null} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <PlaylistEditor list={page} {...contents} form={FORM} errorFor={(field) => (result && !result.ok && result.field === field ? { error: result.message } : {})} words={w} />
      </EditingLock>
    </AdminPage>
  );
}

function Channel({ loaded: { page, lock, lists, times, posts, pager, sources, telegram, forward, takesBig, address, back, words: w } }: { readonly loaded: PageLoaded }) {
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [isSending, setSending] = useState(false);
  const wrong = result && !result.ok ? result : null;
  const errorFor = (name: string) => (wrong && !wrong.post && wrong.field === name ? { error: wrong.message } : {});
  const channels = sources.filter((source) => source.kind !== "person");
  const isConnected = channels.some((source) => source.isThere);
  const isForQuotes = page.look === "quotes";
  // With what's saved for a key: a new program that came in, or another day, is what's in it then.
  const live = <TimesCard key={JSON.stringify([times.times, times.from, times.showsNews])} {...times} form={FORM} error={errorFor("times").error} words={w} />;
  const playlists = <PlaylistsCard lists={lists} makes={page.makesLists} error={errorFor("list").error} words={w} />;
  const connect = (
    <>
      <TelegramCard telegram={telegram} words={w} />
      {isForQuotes ? null : <YouTubeCard error={wrong?.field === "youtube" ? wrong.message : undefined} words={w} />}
    </>
  );
  return (
    <AdminPage title={page.title} back={back} actions={<SeeIt address={address} words={w} />}>
      <ActionNotice result={wrong?.post || ["youtube", "link", "list", "times", "quote", "quotePicture"].includes(wrong?.field ?? "") ? null : (result ?? null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} busy={isSending ? w["channels.admin.sendingLeave"] : null} />
      <EditingLock editing={lock} form={FORM}>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="grid gap-6">
            {isForQuotes ? <WriteQuote key={`quote-${posts[0]?.id ?? ""}`} errorFor={errorFor} words={w} /> : null}
            {times.times.length > 0 ? live : null}
            {lists.length > 0 ? playlists : null}
            <AdminSection
              title={w["channels.admin.posts"]!}
              flush
              actions={
                page.waiting > 0 ? (
                  <ActionButton tone="primary" fields={{ intent: "showAll" }}>
                    {fillWords(w["channels.admin.showWaiting"]!, { count: page.waiting })}
                  </ActionButton>
                ) : undefined
              }
            >
              {posts.length === 0 ? (
                <p className="px-5 py-5 text-[0.9375rem] text-muted-foreground sm:px-6">{w[isConnected ? "channels.admin.postsNone" : isForQuotes ? "channels.admin.quotesNone" : "channels.admin.postsNoneOwn"]}</p>
              ) : (
                <Posts posts={posts} lists={lists} canMove={page.sort === "order" && !isForQuotes} hasPictures={isForQuotes} problem={wrong?.post ? { post: wrong.post, field: wrong.field, message: wrong.message } : null} words={w} />
              )}
              <Pager {...pager} className="border-t border-border px-5 py-4 sm:px-6" />
            </AdminSection>
            {isForQuotes ? null : (
              <AdminSection title={w["channels.admin.addTitle"]!} description={w["channels.admin.addAbout"]}>
                <div className="grid gap-6">
                  <Form method="post" key={`link-${posts[0]?.id ?? ""}`} preventScrollReset className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-start">
                    <input type="hidden" name="intent" value="link" />
                    <Field label={w["channels.admin.linkUrl"]!} {...errorFor("link")}>
                      {(ids) => <Input {...ids} name="url" type="url" required placeholder="https://" maxLength={1000} />}
                    </Field>
                    <Field label={w["channels.admin.linkName"]!}>{(ids) => <Input {...ids} name="title" maxLength={200} />}</Field>
                    <Button type="submit" tone="secondary" className="sm:mt-7">
                      {w["channels.admin.add"]}
                    </Button>
                  </Form>
                  <div className="grid gap-3 border-t border-border pt-6">
                    <Uploads onBusy={setSending} words={w} />
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {w["channels.admin.uploadsAbout"]} {takesBig ? "" : w["channels.admin.small"]}
                    </p>
                  </div>
                </div>
              </AdminSection>
            )}
            {lists.length === 0 && page.sounds > 0 ? playlists : null}
            {times.times.length > 0 || isForQuotes ? null : live}
          </div>
          <div className="grid gap-6">
            {channels.length > 0 ? <SourcesCard sources={sources} bot={telegram.bot} forward={forward} isForQuotes={isForQuotes} words={w} /> : null}
            {isConnected ? null : connect}
            <AdminSection title={w["channels.admin.details"]!}>
              <Form method="post" encType="multipart/form-data" id={FORM} className="grid gap-5">
                <Field label={w["channels.field.title"]!} {...errorFor("title")}>
                  {(ids) => <Input {...ids} name="title" defaultValue={page.title} required maxLength={120} dir="auto" />}
                </Field>
                <Field label={w["channels.field.text"]!}>{(ids) => <TextArea {...ids} name="text" defaultValue={page.text} maxLength={2000} rows={4} dir="auto" />}</Field>
                <PhotoField name="image" label={w["channels.field.picture"]!} hint={w["channels.field.pictureHint"]!} current={page.imageUrl} shape="aspect-square" {...errorFor("picture")} />
                <Field label={w["channels.field.alt"]!}>{(ids) => <Input {...ids} name="imageAlt" defaultValue={page.imageAlt} maxLength={300} />}</Field>
                <Chosen name="shown" label={w["channels.field.shown"]!} value={page.shown} options={SHOWN.map((shown) => [shown, w[`channels.field.shown.${shown}`]!])} />
                <Chosen name="look" label={w["channels.field.look"]!} value={page.look} options={LOOKS.map((look) => [look, w[`channels.field.look.${look}`]!])} />
                {isForQuotes ? <input type="hidden" name="sort" value={page.sort} /> : <Chosen name="sort" label={w["channels.field.sort"]!} value={page.sort} options={SORTS.map((sort) => [sort, w[`channels.field.sort.${sort}`]!])} />}
                <Field label={w["channels.field.join"]!} hint={w["channels.field.joinHint"]!} {...errorFor("join")}>
                  {(ids) => <Input {...ids} name="join" type="url" defaultValue={page.joinUrl ?? ""} placeholder="https://t.me/+" maxLength={300} />}
                </Field>
                {isForQuotes ? (
                  <>
                    <input type="hidden" name="credit" value={page.credit} />
                    {page.canSave ? <input type="hidden" name="canSave" value="1" /> : null}
                  </>
                ) : (
                  <Field label={w["channels.field.credit"]!} hint={w["channels.field.creditHint"]!}>
                    {(ids) => <Input {...ids} name="credit" defaultValue={page.credit} maxLength={120} />}
                  </Field>
                )}
                <Field label={w["channels.field.slug"]!}>{(ids) => <Input {...ids} name="slug" defaultValue={page.slug} maxLength={60} />}</Field>
                {isForQuotes ? null : <Switch name="canSave" value="1" label={w["channels.field.save"]!} defaultChecked={page.canSave} />}
                <p>
                  <Button type="submit">{word("core.admin.save")}</Button>
                </p>
              </Form>
            </AdminSection>
            {isConnected ? (
              <details className="group" open={telegram.found.length > 0 || wrong?.field === "youtube"}>
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[min(var(--radius-card),1rem)] border border-border bg-card px-6 py-4 font-semibold group-open:mb-6 hover:bg-muted [&::-webkit-details-marker]:hidden">
                  {w["channels.admin.more"]}
                  <IconPlus className="size-4.5 transition-transform group-open:rotate-45" />
                </summary>
                <div className="grid gap-6">{connect}</div>
              </details>
            ) : null}
            <div>
              <ActionButton tone="ghost" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["channels.admin.deleteConfirm"]!, { name: page.title })}>
                {w["channels.admin.delete"]}
              </ActionButton>
            </div>
          </div>
        </div>
      </EditingLock>
    </AdminPage>
  );
}

interface Problem {
  readonly post: string;
  readonly field: string | null;
  readonly message: string;
}

interface PostsProps {
  readonly posts: readonly Post[];
  /** The page's playlists, for a recording to be put in. */
  readonly lists: readonly { readonly id: string; readonly title: string }[];
  readonly canMove: boolean;
  /** With each one's picture right beside it. */
  readonly hasPictures: boolean;
  readonly problem: Problem | null;
  readonly words: Words;
}

/** What's on it. */
function Posts({ posts: saved, lists, canMove, hasPictures, problem, words: w }: PostsProps) {
  const word = useAdminWords();
  const { rows: posts, drag, move } = useOrdered(saved);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ol>
      {posts.map((post, index) => {
        const isOpen = open === post.id;
        return (
          <li key={post.id} {...(canMove ? drag.row(index) : {})} className={`border-b border-border last:border-0 ${drag.dragging === index ? "opacity-40" : ""}`}>
            <div className="flex items-center gap-1.5 px-2 hover:bg-muted/50 sm:px-3">
              {canMove ? <DragHandle title={word("core.admin.drag")} {...drag.handle(index)} /> : <span className="w-2" />}
              <ShowSwitch post={post} />
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : post.id)} className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pl-1.5 text-left">
                {post.picture ? <img src={post.picture} alt="" loading="lazy" className="size-11 shrink-0 rounded-[min(var(--radius-control),0.625rem)] bg-muted object-cover" /> : null}
                <span className={`min-w-0 flex-1 ${post.isVisible ? "" : "text-muted-foreground"}`}>
                  <span className="line-clamp-2 font-medium leading-snug" dir="auto">
                    {post.name}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">{post.about}</span>
                </span>
                {post.isWaiting ? <Badge tone="primary">{w["channels.admin.waiting"]}</Badge> : null}
                {post.length ? <span className="type-figures text-sm text-muted-foreground">{post.length}</span> : null}
                <IconChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {canMove ? <Arrows name={post.name} index={index} total={posts.length} onMove={(to) => move(index, to)} className="max-sm:hidden" /> : null}
              {hasPictures ? <PictureButton picture={post.poster} iconFor={post.name} tone="ghost" /> : null}
            </div>
            {isOpen ? (
              <PostForm
                post={post}
                lists={lists}
                problem={problem?.post === post.id ? problem : null}
                onSaved={() => setOpen(null)}
                // On a phone there's no room for these in the row, and nothing to drag with.
                arrows={canMove ? <Arrows name={post.name} index={index} total={posts.length} onMove={(to) => move(index, to)} className="sm:hidden" /> : null}
                words={w}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function ShowSwitch({ post }: { readonly post: Post }) {
  const fetcher = useFetcher();
  const word = useAdminWords();
  const isOn = fetcher.formData ? fetcher.formData.get("on") === "1" : post.isVisible;
  return (
    <input
      type="checkbox"
      role="switch"
      checked={isOn}
      onChange={(event) => void fetcher.submit({ intent: "show", id: post.id, on: event.target.checked ? "1" : "0" }, { method: "post" })}
      aria-label={word("core.admin.show", { name: post.name })}
      className="switch-box mx-1.5"
    />
  );
}

interface PostFormProps {
  readonly post: Post;
  readonly lists: PostsProps["lists"];
  readonly problem: Problem | null;
  readonly onSaved: () => void;
  readonly arrows: ReactNode;
  readonly words: Words;
}

function PostForm({ post, lists, problem, onSaved, arrows, words: w }: PostFormProps) {
  const fetcher = useFetcher<typeof action>();
  const word = useAdminWords();
  const [file, setFile] = useState<{ readonly type: string; readonly size: number; readonly seconds: number | null } | null>(null);
  const result = fetcher.data;
  const isDone = fetcher.state === "idle" && result?.ok === true;
  useEffect(() => {
    if (isDone) onSaved();
    // Once, when it's saved: `onSaved` is new each time.
  }, [isDone]);
  const wrong = result && !result.ok ? result : problem;
  const errorFor = (name: string) => (wrong?.field === name ? { error: wrong.message } : {});
  const isSound = post.kind === "sound";
  return (
    <div className="grid gap-5 border-t border-border bg-muted/40 px-5 py-6 sm:px-6">
      {post.plays ? <audio controls preload="none" src={post.plays} className="w-full" /> : null}
      <fetcher.Form method="post" className="grid gap-5">
        <input type="hidden" name="intent" value="post" />
        <input type="hidden" name="id" value={post.id} />
        <input type="hidden" name="fileType" value={file?.type ?? ""} />
        <input type="hidden" name="fileSize" value={file?.size ?? ""} />
        <input type="hidden" name="fileSeconds" value={file?.seconds ?? ""} />
        {wrong && !wrong.field ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {wrong.message}
          </p>
        ) : null}
        <Field label={w[isSound ? "channels.field.title" : "channels.field.postTitle"]!} {...(isSound ? {} : { hint: w["channels.field.postTitleHint"]! })} {...errorFor("title")}>
          {(ids) => <Input {...ids} name="title" defaultValue={post.title} required={isSound} maxLength={200} dir="auto" />}
        </Field>
        <MarkdownEditor name="text" label={w["channels.field.postText"]!} defaultValue={post.text} rows={6} maxLength={20_000} />
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field label={w["channels.field.tags"]!} hint={w["channels.field.tagsHint"]!}>
            {(ids) => <Input {...ids} name="tags" defaultValue={post.tags} maxLength={400} dir="auto" />}
          </Field>
          <Field label={w["channels.field.day"]!} {...errorFor("date")}>
            {(ids) => <Input {...ids} name="day" type="date" defaultValue={post.day} />}
          </Field>
          {isSound ? <Field label={w["channels.field.credit"]!}>{(ids) => <Input {...ids} name="credit" defaultValue={post.credit} maxLength={120} />}</Field> : <input type="hidden" name="credit" value={post.credit} />}
          <Field label={w["channels.field.link"]!} {...errorFor("link")}>
            {(ids) => <Input {...ids} name="link" defaultValue={post.linkUrl ?? ""} maxLength={1000} placeholder="https://" />}
          </Field>
        </div>
        {lists.length > 0 && (isSound || post.kind === "video") ? (
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">{w["channels.field.lists"]}</legend>
            <input type="hidden" name="hasLists" value="1" />
            <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {lists.map((list) => (
                <Checkbox key={list.id} name="lists" value={list.id} label={list.title} defaultChecked={post.lists.includes(list.id)} />
              ))}
            </div>
          </fieldset>
        ) : null}
        {post.file ? (
          <FileField
            name="file"
            label={w["channels.field.file"]!}
            kinds={["sound"]}
            current={post.file.url}
            {...errorFor("file")}
            onFile={(sent, chosen) => {
              if (!sent || !chosen) return setFile(null);
              void soundLength(chosen).then((seconds) => setFile({ type: sent.type, size: sent.size, seconds }));
            }}
          />
        ) : null}
        <Switch name="visible" value="1" label={w["channels.field.visible"]!} hint={w["channels.field.visibleHint"]!} defaultChecked={post.isVisible} className="max-w-md" />
        <p className="flex flex-wrap gap-2.5">
          <Button type="submit" disabled={fetcher.state !== "idle"}>
            {word("core.admin.save")}
          </Button>
          {post.href ? (
            <a href={post.href} className={buttonClass("secondary")}>
              <IconExternalLink className="size-4.5" />
              {w["channels.admin.see"]}
            </a>
          ) : null}
        </p>
      </fetcher.Form>
      <div className="flex items-center gap-2 border-t border-border pt-4">
        <PictureButton picture={post.poster} tone="secondary" size="sm" />
        {arrows}
        <ActionButton tone="ghost" className="ml-auto text-danger" fields={{ intent: "remove", id: post.id }} confirm={fillWords(w["channels.admin.deletePost"]!, { name: post.name })}>
          {w.delete}
        </ActionButton>
      </div>
    </div>
  );
}

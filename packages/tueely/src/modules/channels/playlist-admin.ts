// What a playlist's editor shows, and what it changes. The page it's on is
// routes/admin-channel.tsx: a playlist has a page like any other.
import { redirect } from "react-router";
import { numberFormat, type ResolvedSite } from "../../core/index.js";
import { formText, logActivity, photoProblem, readImageField, type TueelyServerContext } from "../../server/index.js";
import { SHOWN, SORTS, type ChannelShown, type ChannelSort } from "./kinds.js";
import { cleanNames, deletePlaylist, fillPlaylist, notIn, putIn, takeOut } from "./lists.js";
import type { ListedRow, PlaylistRow } from "./playlist-editor.js";
import { listPlaylists, listPosts, longDay, orderPosts, postName, savePage, type ChannelPage } from "./posts.js";
import { pageView, postView, type PostView } from "./views.js";

/** The most that's listed at once. A longer one still plays whole. */
const LISTED = 1000;

/** A page's playlists, for its editor. */
export async function playlistRows({ db, site }: Pick<TueelyServerContext, "db" | "site">, page: Pick<ChannelPage, "id">): Promise<PlaylistRow[]> {
  return (await listPlaylists(db, { of: page.id, all: true })).map((list) => {
    const view = pageView(site, list);
    return {
      id: list.id,
      title: view.title,
      image: view.image ? { ...view.image, alt: "" } : null,
      paint: view.paint,
      initial: view.initial,
      size: view.size,
      href: site.href("channels.adminPage", { id: list.id }),
      shown: list.own.shown === "all" ? null : site.t(`channels.admin.shown.${list.own.shown}`),
    };
  });
}

/** Why a recording can't be played from here, for a list in the admin. Empty for one that can. */
export const onlyThereText = (site: ResolvedSite, { onlyThere }: Pick<PostView, "onlyThere">): string => (onlyThere ? site.t(onlyThere.isTooBig ? "channels.admin.tooBig" : "channels.admin.onlyThere") : "");

/** What's in a playlist, and what else could be. */
export async function playlistContents({ db, site }: Pick<TueelyServerContext, "db" | "site">, list: ChannelPage): Promise<{ readonly rows: readonly ListedRow[]; readonly others: readonly ListedRow[] }> {
  const [{ posts }, others] = await Promise.all([listPosts(db, list, { all: true, limit: LISTED }), notIn(db, list)]);
  const number = numberFormat(site.site.locale);
  return {
    rows: posts.map((post) => {
      const view = postView(site, list, post);
      const plays = post.plays === 0 ? "" : post.plays === 1 ? site.t("channels.admin.playsOne") : site.t("channels.admin.plays", { count: number.format(post.plays) });
      return {
        id: post.id,
        name: postName(site, post),
        about: [longDay(site, post.postedAt), view.length, plays, onlyThereText(site, view), post.isVisible ? "" : site.t("channels.admin.shown.none")].filter(Boolean).join(", "),
      };
    }),
    others: others.map((post) => ({ id: post.id, name: postName(site, post), about: longDay(site, post.postedAt) })),
  };
}

type Changed = { readonly ok: true } | { readonly ok: false; readonly field: string | null; readonly post: null; readonly message: string } | null;

/** Changes a playlist as its editor asked. `isFree` says whether somebody else has it open: it's asked for before what it says about itself is saved. */
export async function changePlaylist(tueely: TueelyServerContext, actor: string, list: ChannelPage, form: FormData, isFree: () => Promise<string | null>): Promise<Changed> {
  const { db, site } = tueely;
  const refuse = (message: string, field: string | null = null) => ({ ok: false as const, field, post: null, message });
  const log = (key: string, name: string) => logActivity(db, { actor, module: "channels", summary: site.t(`channels.activity.${key}`, { name }) });
  switch (formText(form, "intent", 12)) {
    case "order":
      await orderPosts(db, list, formText(form, "ids", 200_000).split(","));
      return null;
    case "in":
      await putIn(db, list.id, formText(form, "ids", 200_000).split(",").filter(Boolean));
      return null;
    case "out":
      await takeOut(db, list.id, formText(form, "id", 60));
      return null;
    case "delete":
      await deletePlaylist(db, list);
      await log("listDeleted", list.title);
      throw redirect(site.href("channels.adminPage", { id: list.parent!.id }));
  }
  const problem = await isFree();
  if (problem) return refuse(problem);
  const image = await readImageField(tueely, form, "image", list.imageUrl);
  if (!image.ok) return refuse(photoProblem(tueely, image.problem), "picture");
  const title = formText(form, "title", 120);
  const names = cleanNames(formText(form, "names", 2000).split("\n"));
  const saved = await savePage(db, list.id, {
    title,
    slug: formText(form, "slug", 60),
    text: formText(form, "text", 2000),
    credit: formText(form, "credit", 120),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 300),
    joinUrl: null,
    sort: SORTS.find((sort) => sort === formText(form, "sort", 10)) ?? ("oldest" satisfies ChannelSort),
    shown: SHOWN.find((shown) => shown === formText(form, "shown", 10)) ?? ("none" satisfies ChannelShown),
    look: list.look,
    canSave: list.canSave,
    makesLists: false,
    names,
  });
  if (saved !== "ok") return refuse(site.t(`channels.problem.${saved}`), saved);
  if (names.join("\n") !== list.names.join("\n")) await fillPlaylist(db, list);
  await log("listSaved", title);
  return { ok: true };
}

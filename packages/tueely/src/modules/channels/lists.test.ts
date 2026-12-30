import { beforeEach, describe, expect, it } from "vitest";
import { rows, testDatabase } from "../../testing/index.js";
import { addPlaylist, arrange, cleanNames, deletePlaylist, fillPlaylist, playlistsOf, putIn, setPlaylists, takeOut } from "./lists.js";
import { addPage, addPost, deletePage, deletePost, getPage, getPost, listPages, listPlaylists, listPosts, movePage, orderPosts, savePage, savePost, showPost, type NewPost } from "./posts.js";

let { db, sqlite } = testDatabase("channels");
let page = "";
let hour = 0;

const recording = (title: string, more: Partial<NewPost> = {}): NewPost => ({ kind: "sound", title, postedAt: new Date(Date.UTC(2026, 2, 1, hour++)).toISOString(), files: [{ kind: "sound", url: `https://files.example/${hour}.mp3`, seconds: 600 }], ...more });

/** Adds recordings the way they come in: each is looked at once it's there. */
async function add(...titles: readonly (string | NewPost)[]): Promise<string[]> {
  const ids: string[] = [];
  for (const entry of titles) {
    const id = (await addPost(db, page, typeof entry === "string" ? recording(entry) : entry))!;
    await arrange(db, page, [id]);
    ids.push(id);
  }
  return ids;
}

/** Each playlist with the names of what's in it. */
async function lists(): Promise<Record<string, string[]>> {
  const all = await listPlaylists(db, { of: page, all: true });
  return Object.fromEntries(await Promise.all(all.map(async (list) => [list.title, (await listPosts(db, list, { all: true })).posts.map((post) => post.title)])));
}

beforeEach(async () => {
  ({ db, sqlite } = testDatabase("channels"));
  page = (await addPage(db, "Evening class"))!;
  hour = 0;
});

describe("playlists that make themselves", () => {
  it("start with the second lesson of something, and take in what comes after", async () => {
    await add("The first lesson of Bread at home", "Questions about flour");
    expect(await lists()).toEqual({});
    await add("Lesson (2) of Bread at home", "Bread at home (3)", "Another evening");
    expect(await lists()).toEqual({ "Bread at home": ["The first lesson of Bread at home", "Lesson (2) of Bread at home", "Bread at home (3)"] });
    const [list] = await listPlaylists(db);
    expect(list).toMatchObject({ slug: "bread-at-home", sort: "oldest", names: ["Bread at home"], series: "bread at home", count: 3, sounds: 3, seconds: 1800, parent: { id: page, slug: "evening-class", title: "Evening class" } });
    // On its own page it's still one of all.
    expect((await listPosts(db, (await getPage(db, { id: page }))!)).total).toBe(5);
    // And it isn't a page of its own.
    expect((await listPages(db)).map((entry) => entry.title)).toEqual(["Evening class"]);
  });

  it("have a short name, and what else was said about it as their text", async () => {
    await add("Lesson 1 of the hearth: stones - a book by Someone (who bakes)", "Lesson 2 of the hearth: stones - a book by Someone (who bakes)");
    expect(await listPlaylists(db)).toMatchObject([{ title: "The hearth: stones", text: "a book by Someone (who bakes)", names: ["The hearth: stones"], count: 2 }]);
  });

  it("aren't made when the owner doesn't want them", async () => {
    sqlite.prepare("UPDATE channels_pages SET makes_lists = 0").run();
    await add("Bread at home (1)", "Bread at home (2)");
    expect(await lists()).toEqual({});
    await addPlaylist(db, page, "Bread at home");
    await add("Bread at home (3)");
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (1)", "Bread at home (2)", "Bread at home (3)"] });
  });

  it("don't come back once they're deleted, and leave their recordings", async () => {
    await add("Bread at home (1)", "Bread at home (2)", "Soup (1)");
    const [list] = await listPlaylists(db);
    await deletePlaylist(db, list!);
    await add("Bread at home (3)", "Soup (2)");
    expect(Object.keys(await lists())).toEqual(["Soup"]);
    expect((await getPage(db, { id: page }))?.count).toBe(5);
    expect(rows(sqlite, "SELECT COUNT(*) AS count FROM channels_listed")).toEqual([{ count: 2 }]);
  });

  it("find everything there is, for a page that has had recordings for years", async () => {
    for (const title of ["Bread at home (1)", "Soup, lesson 1", "Bread at home (2)", "Soup, lesson 2", "Open day"]) await addPost(db, page, recording(title));
    await arrange(db, page);
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (1)", "Bread at home (2)"], Soup: ["Soup, lesson 1", "Soup, lesson 2"] });
    await arrange(db, page);
    expect(Object.keys(await lists())).toHaveLength(2);
  });

  it("take videos too, and nothing that's read", async () => {
    await add(recording("Bread at home (1)", { kind: "video", files: [{ kind: "video", url: "https://files.example/1.mp4" }] }), { kind: "text", title: "Bread at home (2)" }, "Bread at home (3)");
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (1)", "Bread at home (3)"] });
  });
});

describe("a playlist's names", () => {
  it("bring in what has one of them in its own, and let go of what doesn't any more", async () => {
    await add("A walk to the mill", "The mill in winter", "The oven", "Flour");
    const id = (await addPlaylist(db, page, "Out and about", { names: ["The mill", "Walk to the mill"] }))!;
    expect(await lists()).toEqual({ "Out and about": ["A walk to the mill", "The mill in winter"] });
    sqlite.prepare("UPDATE channels_pages SET names = ? WHERE id = ?").run("Oven\nFlour", id);
    await fillPlaylist(db, { id, parent: { id: page } });
    expect(await lists()).toEqual({ "Out and about": ["The oven", "Flour"] });
  });

  it("are looked at again when a recording gets another name", async () => {
    const [one] = await add("The oven", "The oven, again");
    await addPlaylist(db, page, "The oven");
    sqlite.prepare("UPDATE channels_posts SET title = 'The hearth' WHERE id = ?").run(one!);
    await arrange(db, page, [one!]);
    expect(await lists()).toEqual({ "The oven": ["The oven, again"] });
  });

  it("are kept once each, without the empty ones", () => {
    expect(cleanNames([" The  oven ", "", "the oven", "…", "Flour"])).toEqual(["The oven", "Flour"]);
  });

  it("can put one recording in several", async () => {
    const [one] = await add("The oven in winter");
    await addPlaylist(db, page, "Winter");
    await addPlaylist(db, page, "The oven");
    expect((await playlistsOf(db, [one!, "nobody"])).get(one!)?.map((list) => list.title)).toEqual(["Winter", "The oven"]);
  });
});

describe("a playlist somebody arranges", () => {
  it("has what they put in, and not what they took out", async () => {
    const [one, two, three] = await add("Bread at home (1)", "Bread at home (2)", "Questions about flour");
    const [list] = await listPlaylists(db);
    await putIn(db, list!.id, [three!, three!, "nobody"]);
    await takeOut(db, list!.id, one!);
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (2)", "Questions about flour"] });
    // Whatever it's called from now on, and whatever else comes in.
    await arrange(db, page);
    await fillPlaylist(db, list!);
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (2)", "Questions about flour"] });
    await setPlaylists(db, one!, [list!.id]);
    await setPlaylists(db, two!, []);
    expect(await lists()).toEqual({ "Bread at home": ["Bread at home (1)", "Questions about flour"] });
    // One of two has a number now: it isn't a series any more, so each keeps its whole name.
    expect((await getPage(db, { id: list!.id }))?.series).toBe("");
  });

  it("takes only what's on its own page", async () => {
    const other = (await addPage(db, "Walks"))!;
    const elsewhere = (await addPost(db, other, recording("Birds")))!;
    const id = (await addPlaylist(db, page, "Mornings"))!;
    await putIn(db, id, [elsewhere]);
    expect(await lists()).toEqual({ Mornings: [] });
  });

  it("can be put in another order, on its own", async () => {
    const [one, two, three] = await add("Bread at home (1)", "Bread at home (2)", "Bread at home (3)");
    const [list] = await listPlaylists(db);
    await orderPosts(db, list!, [three!, one!]);
    const inOrder = async (of: Parameters<typeof listPosts>[1]) => (await listPosts(db, of, { sort: "order" })).posts.map((post) => post.id);
    expect(await inOrder(list!)).toEqual([three, two, one]);
    expect(await inOrder(await getPage(db, { id: page }))).toEqual([one, two, three]);
  });

  it("moves among the page's own", async () => {
    await addPage(db, "Walks");
    const [one] = [(await addPlaylist(db, page, "One"))!, (await addPlaylist(db, page, "Two"))!];
    await movePage(db, one, 1);
    expect((await listPlaylists(db, { of: page, all: true })).map((list) => list.title)).toEqual(["Two", "One"]);
    expect((await listPages(db, { all: true })).map((entry) => entry.title)).toEqual(["Evening class", "Walks"]);
  });
});

describe("what people see of a playlist", () => {
  const input = (more: object) => ({ title: "Evening class", slug: "", text: "", credit: "Nora", imageUrl: null, imageAlt: "", joinUrl: "https://t.me/+abc", sort: "newest" as const, shown: "all" as const, look: "posts" as const, canSave: false, makesLists: true, names: [], ...more });

  it("follows its page: who's heard, where to join, whether it can be saved, and who finds it", async () => {
    await add("Bread at home (1)", "Bread at home (2)");
    await savePage(db, page, input({}));
    const of = async () => (await getPage(db, { slug: "bread-at-home" }))!;
    expect(await of()).toMatchObject({ credit: "Nora", joinUrl: "https://t.me/+abc", canSave: false, shown: "all", own: { credit: "", shown: "all" } });
    await savePage(db, page, input({ shown: "link" }));
    expect((await of()).shown).toBe("link");
    await savePage(db, page, input({ shown: "none" }));
    expect(await of()).toMatchObject({ shown: "none", own: { shown: "all" } });
  });

  it("is only what's on the site, and nothing when that's nothing", async () => {
    const [one, two] = await add("Bread at home (1)", "Bread at home (2)");
    await showPost(db, one!, false);
    expect((await listPlaylists(db)).map((list) => list.count)).toEqual([1]);
    await showPost(db, two!, false);
    expect(await listPlaylists(db)).toEqual([]);
    expect(await listPlaylists(db, { all: true })).toHaveLength(1);
  });

  it("has each recording at its own name, and goes when its page does", async () => {
    const [one] = await add("Bread at home (1)", "Bread at home (2)", "Flour");
    const [list] = await listPlaylists(db);
    expect((await getPost(db, { page: list!, slug: "bread-at-home-1" }))?.id).toBe(one);
    expect(await getPost(db, { page: list!, slug: "flour" })).toBeNull();
    const tueely = { db } as Parameters<typeof deletePost>[0];
    await deletePost(tueely, one!);
    expect((await getPage(db, { id: list!.id }))?.count).toBe(1);
    await deletePage(tueely, page);
    expect(rows(sqlite, "SELECT id FROM channels_pages UNION ALL SELECT list_id FROM channels_listed UNION ALL SELECT id FROM channels_posts")).toEqual([]);
  });
});

it("keeps a recording's playlists when its words are changed here", async () => {
  const [one] = await add("Bread at home (1)", "Bread at home (2)");
  const tueely = { db, site: { site: { timezone: "America/Toronto" } } } as Parameters<typeof savePost>[0];
  await savePost(tueely, one!, { title: "Flour", text: "", credit: "", tags: [], day: "", linkUrl: null, isVisible: true, sound: { url: "https://files.example/1.mp3" } });
  await arrange(db, page, [one!]);
  expect(await lists()).toEqual({ "Bread at home": ["Bread at home (2)"] });
});

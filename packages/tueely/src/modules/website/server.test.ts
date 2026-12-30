import { beforeEach, describe, expect, it } from "vitest";
import type { SiteConfig, StaffRole } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { tueelyContext } from "../../server/context.js";
import { renderPage, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { catalog } from "../catalog/index.js";
import { channels } from "../channels/index.js";
import { addPage, addPost } from "../channels/posts.js";
import { saveTimes } from "../channels/times.js";
import { events } from "../events/index.js";
import { forms } from "../forms/index.js";
import { saveForm } from "../forms/server.js";
import { starterForm } from "../forms/starters.js";
import { giving } from "../giving/index.js";
import { EMPTY_PLAN, savePlan, type GivingPlan } from "../giving/server.js";
import { website } from "./index.js";
import * as faqPage from "./routes/faq.js";
import * as adminPage from "./routes/admin-page.js";
import * as adminPages from "./routes/admin-pages.js";
import * as page from "./routes/page.js";
import * as peoplePage from "./routes/admin-people.js";
import * as preview from "./routes/preview.js";
import { emptySection, type PageSection, type SectionKind } from "./section.js";
import type { SectionContents } from "./section-contents.js";
import { getPublishedPage, listFaqs, listPages, listPeople, menuPages, moveEntry, saveFaq, savePage, savePerson, type PageInput, type PageResult, type Person } from "./server.js";

type PersonInput = Omit<Person, "id">;

const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto", url: "https://demo.example" }, modules: [website()] };
let db: Database;
beforeEach(() => {
  ({ db } = testDatabase("website"));
});

const RESERVED = new Set(["menu"]);
const words = (overrides: Partial<PageInput> = {}): PageInput => ({ title: "Our story", slug: "", intro: "", body: "It began with an oven.", imageUrl: null, imageAlt: "", place: "header", showsPeople: false, isPublished: true, ...overrides });

describe("pages", () => {
  it("get an address from their title, or the one typed", async () => {
    await savePage(db, null, words(), RESERVED);
    await savePage(db, null, words({ title: "Private hire", slug: "Hire Us!" }), RESERVED);
    expect((await listPages(db)).map((entry) => entry.slug)).toEqual(["our-story", "hire-us"]);
  });

  it("can't take another page's address, or one the site has a page at", async () => {
    await savePage(db, null, words(), RESERVED);
    expect(await savePage(db, null, words(), RESERVED)).toEqual({ ok: false, problem: "slugTaken" });
    expect(await savePage(db, null, words({ title: "Menu" }), RESERVED)).toEqual({ ok: false, problem: "slugTaken" });
    expect(await savePage(db, null, words({ title: " " }), RESERVED)).toEqual({ ok: false, problem: "title" });
    expect(await savePage(db, null, words({ title: "???" }), RESERVED)).toEqual({ ok: false, problem: "slug" });
    expect(await savePage(db, "gone", words({ title: "Gone" }), RESERVED)).toEqual({ ok: false, problem: "notFound" });
  });

  it("stay off the site and out of the menu until they're published", async () => {
    await savePage(db, null, words({ isPublished: false }), RESERVED);
    await savePage(db, null, words({ title: "Allergies", place: "none" }), RESERVED);
    expect(await getPublishedPage(db, "our-story")).toBeNull();
    expect(await menuPages(db)).toEqual({ pages: [], hasFaqs: false });
    const { context } = testContext(config, { db });
    const routes = [{ id: "page", path: "/:page", loader: page.loader, Component: page.default }];
    expect(await renderPage(context, routes, "https://demo.example/our-story")).toMatchObject({ status: 404 });
    expect(await renderPage(context, routes, "https://demo.example/allergies")).toMatchObject({ status: 200, html: expect.stringContaining("It began with an oven.") });
  });

  it("go in the owner's order", async () => {
    await savePage(db, null, words({ title: "One" }), RESERVED);
    const two = await savePage(db, null, words({ title: "Two" }), RESERVED);
    await moveEntry(db, "pages", two.ok ? two.id : "", -1);
    expect((await menuPages(db)).pages.map((entry) => entry.title)).toEqual(["Two", "One"]);
  });
});

describe("questions", () => {
  it("are shown under their topics, and told to search engines", async () => {
    await saveFaq(db, null, { question: "Do you do gluten-free?", answer: "Yes, a **separate** base.", topic: "Food", isVisible: true, isFeatured: true });
    await saveFaq(db, null, { question: "Is there parking?", answer: "On the street.", topic: "Getting here", isVisible: true, isFeatured: false });
    await saveFaq(db, null, { question: "Old one", answer: "No.", topic: "Food", isVisible: false, isFeatured: true });
    expect(await saveFaq(db, null, { question: "Empty", answer: " ", topic: "", isVisible: true, isFeatured: false })).toBe(false);
    expect((await listFaqs(db, { featured: true })).map((faq) => faq.question)).toEqual(["Do you do gluten-free?"]);
    const { context } = testContext(config, { db });
    const shown = await renderPage(context, [{ id: "faq", path: "/faq", loader: faqPage.loader, Component: faqPage.default }], "https://demo.example/faq");
    if (shown instanceof Response) throw new Error("expected a page");
    expect(shown.html).toContain("<strong>separate</strong>");
    expect(shown.html).toContain("Getting here");
    expect(shown.html).toContain("FAQPage");
    expect(shown.html).not.toContain("Old one");
  });
});

describe("people", () => {
  it("need a name", async () => {
    expect(await savePerson(db, null, { name: " ", role: "Baker", team: "", bio: "", imageUrl: null, isVisible: true })).toBe(false);
    expect(await savePerson(db, null, { name: "Ada", role: "Baker", team: "", bio: "", imageUrl: null, isVisible: true })).toBe(true);
  });
});

describe("sections", () => {
  const all = [website(), events(), forms(), catalog()];
  const site = { ...config, modules: all };
  const routes = [{ id: "page", path: "/:page", loader: page.loader, Component: page.default }];
  const section = (kind: SectionKind, more: Partial<PageSection>): PageSection => ({ ...emptySection(kind, `${kind}1`), ...more });
  const put = (sections: readonly PageSection[], more: Partial<PageInput> = {}) => savePage(db, null, words({ body: "", sections, ...more }), RESERVED);
  const show = async (modules = site, off: readonly string[] = []) => {
    const { context, tueely } = testContext(modules, { db });
    context.set(tueelyContext, { ...tueely, site: tueely.site.without(off) });
    const shown = await renderPage(context, routes, "https://demo.example/our-story");
    if (shown instanceof Response) throw new Error("expected a page");
    return shown.html;
  };
  beforeEach(() => {
    ({ db } = testDatabase("website", "events", "forms", "catalog"));
  });

  it("come after a page's text, in order, each with a heading of its own", async () => {
    await put(
      [
        section("text", { title: "First", text: "Some **words**.", links: [{ label: "Write to us", href: "/contact" }] }),
        section("steps", { title: "Second", items: [{ photo: "", photoAlt: "", title: "Sign up", text: "", link: null }] }),
        section("call", { title: "Not this one", on: false }),
      ],
      { body: "The text." },
    );
    const html = await show();
    expect(html.indexOf("The text.")).toBeLessThan(html.indexOf("First"));
    expect(html.indexOf("First")).toBeLessThan(html.indexOf("Second"));
    expect(html).toContain('id="first"');
    expect(html).toContain("<strong>words</strong>");
    expect(html).not.toContain("Not this one");
  });

  it("leave themselves out when there's nothing to show, or their feature is off", async () => {
    const form = await saveForm(db, null, { ...starterForm(testContext(site, { db }).tueely.site, "joining"), title: "Join the garden club" });
    await put([section("cards", { title: "No tiles" }), section("events", { title: "No events" }), section("people", { title: "Nobody" }), section("form", { from: form.ok ? form.id : "" })]);
    const html = await show();
    for (const heading of ["No tiles", "No events", "Nobody"]) expect(html).not.toContain(heading);
    expect(html).toContain("Join the garden club");
    expect(await show({ ...config, modules: [website(), events(), catalog()] })).not.toContain("Join the garden club");
  });

  it("don't link to what's switched off", async () => {
    await put([section("text", { title: "Come along", text: "See [what's on](/events).", links: [{ label: "Tickets", href: "/events" }, { label: "Elsewhere", href: "https://example.com" }] })]);
    expect(await show()).toContain("Tickets");
    const html = await show(site, ["events"]);
    expect(html).toContain("what’s on");
    expect(html).not.toContain("Tickets");
    expect(html).toContain("Elsewhere");
  });

  it("show people by team, and one team when that's asked", async () => {
    await savePerson(db, null, { name: "Ada", role: "Drawing", team: "Teachers", bio: "", imageUrl: null, isVisible: true });
    await savePerson(db, null, { name: "Bo", role: "Treasurer", team: "The board", bio: "", imageUrl: null, isVisible: true });
    await put([section("people", { from: "Teachers" })]);
    const html = await show();
    expect(html).toContain("Ada");
    expect(html).not.toContain("Bo");
  });

  it("don't say the page's own name again", async () => {
    const form = await saveForm(db, null, { ...starterForm(testContext(site, { db }).tueely.site, "joining"), title: "Our Story" });
    await savePerson(db, null, { name: "Ada", role: "Drawing", team: "", bio: "", imageUrl: null, isVisible: true });
    const heading = (html: string, words: string) => [...html.matchAll(/<h[12][^>]*>([^<]*)</g)].filter((match) => match[1]!.toLowerCase() === words).length;
    await put([section("form", { from: form.ok ? form.id : "" })]);
    expect(heading(await show(), "our story")).toBe(1);
    // Under any other name it's there.
    await savePage(db, null, words({ title: "Join in", body: "", sections: [section("form", { from: form.ok ? form.id : "" })] }), RESERVED);
    const { context } = testContext(site, { db });
    expect(heading(((await renderPage(context, routes, "https://demo.example/join-in")) as { html: string }).html, "our story")).toBe(1);
  });

  it("have a limit to how much they hold together", async () => {
    const long = Array.from({ length: 30 }, (_, index) => ({ ...section("text", { text: "x".repeat(9000) }), id: `t${index}` }));
    expect(await put(long)).toEqual({ ok: false, problem: "tooLong" });
  });

  it("stay as they are when a page is saved without them", async () => {
    const saved = await put([section("call", { title: "Come and see" })]);
    await savePage(db, saved.ok ? saved.id : "", words({ title: "Our story", body: "New words." }), RESERVED);
    expect(await show()).toContain("Come and see");
  });
});

describe("a section about something else on the site", () => {
  const modules = [website(), channels(), giving()];
  const routes = [{ id: "page", path: "/:page", loader: page.loader, Component: page.default }];
  const show = async (kind: SectionKind) => {
    await savePage(db, null, words({ title: `About ${kind}`, body: "", sections: [emptySection(kind, "one")] }), RESERVED);
    const shown = await renderPage(testContext({ ...config, modules }, { db }).context, routes, `https://demo.example/about-${kind}`);
    if (shown instanceof Response) throw new Error("expected a page");
    return shown.html;
  };
  beforeEach(() => {
    ({ db } = testDatabase("website", "channels", "giving"));
  });

  it("shows what's new in the channels, or the first of them when none of it is news", async () => {
    const book = (await addPage(db, "The long book"))!;
    for (const title of ["Chapter one", "Chapter two"]) await addPost(db, book, { kind: "sound", title, files: [{ kind: "sound", url: "https://files.example/a.mp3", seconds: 60 }] });
    await db.prepare("UPDATE channels_pages SET sort = 'order'").run();
    const read = await show("channels");
    expect(read).toContain("The long book");
    expect(read).toContain("Play from the start");
    expect(read).not.toContain("/api/recordings/");
    // Of a longer one, the first few, and where the player finds the rest.
    for (const title of ["three", "four", "five", "six", "seven"].map((number) => `Chapter ${number}`)) await addPost(db, book, { kind: "sound", title, files: [{ kind: "sound", url: "https://files.example/a.mp3", seconds: 60 }] });
    const longer = (await renderPage(testContext({ ...config, modules }, { db }).context, routes, "https://demo.example/about-channels")) as { data: Record<string, unknown> };
    expect(longer.data.page).toMatchObject({ sections: [{ posts: { length: 6 }, queue: { length: 6 }, all: "/api/recordings/the-long-book" }] });
    const walks = (await addPage(db, "Walks"))!;
    await addPost(db, walks, { kind: "text", text: "Boots on" });
    const { html } = (await renderPage(testContext({ ...config, modules }, { db }).context, routes, "https://demo.example/about-channels")) as { html: string };
    expect(html).toContain("Boots on");
    expect(html).not.toContain("Chapter one");
  });

  it("shows the next few of what's live, and nothing when that's nothing", async () => {
    expect(await show("live")).not.toContain("<section");
    const page = (await addPage(db, "Evening class"))!;
    const times = [0, 1, 2, 3, 4, 5].map((weekday) => ({ weekday, startsAt: "20:30", title: `Class ${weekday}`, text: "" }));
    await saveTimes(db, page, { times, from: null, showsNews: true });
    const html = await show("live");
    expect(html.match(/Class \d/g)).toHaveLength(3);
    expect(html).toMatch(/>Live<\/span><\/h2>.*href="\/live"[^>]*>The whole week/s);
    // The time zone is said where the whole week is.
    expect(html).not.toContain("Times are in");
  });

  it("shows the quote for today, from every page of them or from one, and nothing without any", async () => {
    expect(await show("quotes")).not.toContain("<section");
    const door = (await addPage(db, "On the door", { look: "quotes" }))!;
    await addPost(db, door, { kind: "text", text: "Nadia said:\nThe first loaf is for you.\n— The Baker's Notes" });
    const one = await show("quotes");
    expect(one).toMatch(/>On the door<\/h2>/);
    expect(one).toMatch(/Nadia said:<\/p>.*The first loaf is for you\..*The Baker’s Notes<\/p>/s);
    expect(one).toMatch(/href="\/quotes"[^>]*>All quotes/);

    const floor = (await addPage(db, "From the floor", { look: "quotes" }))!;
    await addPost(db, floor, { kind: "text", text: "Sweep first.", postedAt: "2026-01-02T12:00:00.000Z" });
    const from = async (id: string, title: string) => {
      const saved = await savePage(db, null, words({ title, body: "", sections: [{ ...emptySection("quotes", "one"), from: id }] }), RESERVED);
      const { slug } = (await listPages(db)).find((entry) => saved.ok && entry.id === saved.id)!;
      return ((await renderPage(testContext({ ...config, modules }, { db }).context, routes, `https://demo.example/${slug}`)) as { html: string }).html;
    };
    expect(await from(floor, "While it's there")).toContain("Sweep first.");
    // One that's hidden since, or isn't for quotes any more, isn't shown from anywhere else.
    await db.prepare("UPDATE channels_pages SET shown = 'none' WHERE id = ?").bind(floor).run();
    expect(await from(floor, "Once it isn't")).not.toContain("<section");
  });

  it("leads from giving to what it doesn't show", async () => {
    const pay = { id: "p", on: true, kind: "link" as const, title: "PayPal", text: "", url: "https://paypal.me/examplehall", button: "", details: [] };
    const cash = { ...pay, id: "c", kind: "cash" as const, title: "Cash", url: "" };
    const amounts = [{ id: "a", minor: 2500, text: "A week of chalk" }];
    const link = async (plan: Partial<GivingPlan>) => {
      await savePlan(db, { ...EMPTY_PLAN, ...plan });
      return /href="\/support-us(#\w+)?"[^>]*>([^<]+)/.exec(await show("giving"))?.slice(1, 3);
    };
    expect(await link({ amounts, ways: [pay, cash] })).toEqual(["#ways", "Other ways to give"]);
    expect(await link({ ways: [pay, cash], body: "Chalk, mostly." })).toEqual(["#body", "Where it goes"]);
    expect(await link({ ways: [pay, cash], helps: [{ id: "h", title: "Give a Saturday", text: "", href: "" }] })).toEqual(["#helps", "Help without money"]);
    expect(await link({ ways: [pay, cash] })).toBeUndefined();
  });
});

describe("a page's editor", () => {
  const open = async (role: StaffRole, id: string) => {
    const { open: get } = await signedIn(config, db, { id: role, name: role, role });
    return (await get([{ id: "page", path: "/admin/website/pages/:id", loader: adminPage.loader, Component: adminPage.default }], `/admin/website/pages/${id}`)) as { html: string };
  };

  it("has the people it shows, each with a way to change them, and no empty box over them", async () => {
    await savePerson(db, null, { name: "Ada Lum", role: "Cook", team: "", bio: "", imageUrl: null, isVisible: false });
    const saved = await savePage(db, null, words({ title: "Who we are", body: "", showsPeople: true }), RESERVED);
    const { html } = await open("editor", saved.ok ? saved.id : "");
    expect(html).toContain('aria-label="Edit Ada Lum"');
    expect(html).toContain("Not on the site");
    expect(html).toContain("Add someone");
    expect(html).toContain("Write some text");
    expect(html).not.toMatch(/<textarea[^>]*name="body"/);
  });

  it("opens what the page is, when that's one section", async () => {
    const call = { ...emptySection("call", "c1"), title: "Come and see" };
    const one = await savePage(db, null, words({ sections: [call] }), RESERVED);
    const two = await savePage(db, null, words({ title: "Another", sections: [call, { ...call, id: "c2" }] }), RESERVED);
    const isOpen = async (saved: PageResult) => (await open("editor", saved.ok ? saved.id : "")).html.includes('aria-expanded="true"');
    expect([await isOpen(one), await isOpen(two)]).toEqual([true, false]);
  });
});

describe("the list of pages", () => {
  it("has those that come with the features too, and where each is changed, for whoever may", async () => {
    ({ db } = testDatabase("website", "events"));
    const list = async (role: StaffRole) => {
      const { open } = await signedIn({ ...config, modules: [website(), events()] }, db, { id: role, name: role, role });
      const { data } = (await open([{ id: "pages", path: "/admin/website/pages", loader: adminPages.loader, Component: adminPages.default }], "/admin/website/pages")) as unknown as { data: { pages: { made: { address: string; href: string }[] } } };
      return data.pages.made.map((made) => `${made.address} at ${made.href}`);
    };
    expect(await list("editor")).toEqual(["/faq at /admin/website/questions", "/events at /admin/events"]);
    expect(await list("owner")).toEqual(["/visit at /admin/business", "/faq at /admin/website/questions", "/events at /admin/events"]);
  });
});

describe("the preview of a section", () => {
  const ask = (section: unknown, headers: Record<string, string> = {}) =>
    new Request("https://demo.example/admin/website/preview", { method: "POST", headers: { Origin: "https://demo.example", ...headers }, body: new URLSearchParams({ section: JSON.stringify(section) }) });
  const run = async (context: unknown, request: Request) => (await preview.action({ context, request, params: {} } as never)) as Response;

  it("is for people who may change the site", async () => {
    const { context } = testContext({ admin: true, ...config }, { db });
    await expect(run(context, ask(emptySection("call", "c1")))).rejects.toBeInstanceOf(Response);
    const cook = await signedIn(config, db, { id: "cook", name: "Cook", role: "staff" });
    await expect(run(cook.context, ask(emptySection("call", "c1"), { Cookie: cook.cookie }))).rejects.toBeInstanceOf(Response);
  });

  it("gives what the page will draw, even for one that's switched off, and nothing when there's nothing in it", async () => {
    const { context, cookie } = await signedIn(config, db, { id: "ed", name: "Ed", role: "editor" });
    const view = async (section: unknown) => ((await (await run(context, ask(section, { Cookie: cookie }))).json()) as { view: unknown }).view;
    expect(await view({ ...emptySection("call", "c1"), title: "Come and see", on: false })).toMatchObject({ kind: "call", title: "Come and see", tone: "brand" });
    expect(await view(emptySection("call", "c1"))).toBeNull();
    expect(await view("nonsense")).toBeNull();
  });

  describe("and what it shows from elsewhere", () => {
    const everyone: PersonInput[] = [
      { name: "Ada Lum", role: "Cook", team: "Kitchen", bio: "", imageUrl: null, isVisible: true },
      { name: "Bo Reyes", role: "Host", team: "Floor", bio: "", imageUrl: null, isVisible: true },
      { name: "Cy Olsen", role: "Baker", team: "Kitchen", bio: "", imageUrl: null, isVisible: false },
    ];
    const asked = async (role: StaffRole, section: Partial<PageSection> & { readonly kind: SectionKind }, more: SiteConfig["modules"] = []) => {
      const { context, cookie } = await signedIn({ ...config, modules: [website(), ...more] }, db, { id: role, name: role, role });
      return ((await (await run(context, ask({ ...emptySection(section.kind, "s1"), ...section }, { Cookie: cookie }))).json()) as { contents: SectionContents | null }).contents;
    };

    it("lists the people to change right there, those who don't show too, or one team", async () => {
      for (const person of everyone) await savePerson(db, null, person);
      const all = await asked("editor", { kind: "people" });
      expect(all).toMatchObject({ of: "people", team: "", all: { href: "/admin/website/people", label: "Everything in People" } });
      expect(all?.of === "people" && all.people.map((person) => [person.name, person.isVisible])).toEqual([["Ada Lum", true], ["Bo Reyes", true], ["Cy Olsen", false]]);
      const team = await asked("editor", { kind: "people", from: "Kitchen" });
      expect(team?.of === "people" && [team.team, ...team.people.map((person) => person.name)]).toEqual(["Kitchen", "Ada Lum", "Cy Olsen"]);
    });

    it("moves one of a team past the others", async () => {
      for (const person of everyone) await savePerson(db, null, person);
      const [ada, , cy] = await listPeople(db, { includeHidden: true });
      const { send } = await signedIn(config, db, { id: "ed", name: "Ed", role: "editor" });
      await send([{ id: "people", path: "/admin/website/people", loader: peoplePage.loader, action: peoplePage.action }], "/admin/website/people", { intent: "move", id: cy!.id, to: ada!.id });
      expect((await listPeople(db, { includeHidden: true })).map((person) => person.name)).toEqual(["Cy Olsen", "Ada Lum", "Bo Reyes"]);
    });

    it("lists the questions of its topic, or those for the home page", async () => {
      const faq = { answer: "Yes.", isVisible: true };
      await saveFaq(db, null, { ...faq, question: "Is there parking?", topic: "Getting here", isFeatured: false });
      await saveFaq(db, null, { ...faq, question: "Are dogs welcome?", topic: "", isFeatured: true });
      const topic = await asked("editor", { kind: "faq", from: "Getting here" });
      expect(topic?.of === "faqs" && [topic.note, topic.isFeatured, topic.topic, ...topic.faqs.map((entry) => entry.question)]).toEqual(["", false, "Getting here", "Is there parking?"]);
      const home = await asked("editor", { kind: "faq" });
      expect(home?.of === "faqs" && [home.note, home.isFeatured, ...home.faqs.map((entry) => entry.question)]).toEqual(["The ones with “Also on the home page” switched on.", true, "Are dogs welcome?"]);
    });

    it("leads to the channel whose times it shows, or to where they'd be written", async () => {
      ({ db } = testDatabase("website", "channels"));
      const names = async (from = "") => {
        const contents = await asked("manager", { kind: "live", from }, [channels()]);
        return contents?.of === "entries" ? contents.entries.map((entry) => entry.name) : contents;
      };
      const [evenings, walks] = [(await addPage(db, "Evenings"))!, (await addPage(db, "Walks"))!];
      for (const id of [evenings, walks]) await addPost(db, id, { kind: "text", text: "Hello" });
      expect(await names()).toEqual(["Evenings", "Walks"]);
      await saveTimes(db, walks, { times: [{ weekday: 6, startsAt: "10:00", title: "The hill", text: "" }], from: null, showsNews: true });
      expect(await names()).toEqual(["Walks"]);
      expect(await names(evenings)).toEqual(["Evenings"]);
    });

    it("leads to the pages of quotes", async () => {
      ({ db } = testDatabase("website", "channels"));
      await addPage(db, "Evenings");
      const [door, floor] = [(await addPage(db, "On the door", { look: "quotes" }))!, (await addPage(db, "From the floor", { look: "quotes" }))!];
      const names = async (from = "") => {
        const contents = await asked("manager", { kind: "quotes", from }, [channels()]);
        return contents?.of === "entries" ? contents.entries.map((entry) => [entry.name, entry.href]) : contents;
      };
      expect(await names()).toEqual([["On the door", `/admin/channels/${door}`], ["From the floor", `/admin/channels/${floor}`]]);
      expect(await names(floor)).toEqual([["From the floor", `/admin/channels/${floor}`]]);
    });

    it("leads to a form's own editor, for whoever may change forms", async () => {
      ({ db } = testDatabase("website", "forms"));
      const saved = await saveForm(db, null, { ...starterForm(testContext({ ...config, modules: [website(), forms()] }, { db }).tueely.site, "joining"), title: "Join the club" });
      const id = saved.ok ? saved.id : "";
      expect(await asked("manager", { kind: "form", from: id }, [forms()])).toMatchObject({ of: "entries", entries: [{ name: "Join the club", href: `/admin/forms/${id}` }], all: { href: "/admin/forms" }, add: null });
      expect(await asked("staff", { kind: "text" }).catch(() => "refused")).toBe("refused");
      expect(await asked("editor", { kind: "text" })).toBeNull();
      expect(await asked("editor", { kind: "form", from: id })).toBeNull();
    });
  });
});

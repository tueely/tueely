import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { loyalty } from "./index.js";
import * as admin from "./routes/admin-cards.js";
import * as joinPage from "./routes/join-page.js";
import { findCards, getCard, giveReward, listCardEvents, loyaltyPlan, makeCard, openCard, readCardCode, stampCard, undoLast, type LoyaltyCard } from "./server.js";

const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto", locale: "en-CA" }, modules: [loyalty()] };
const PLAN = { stamps: 10 };

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

beforeEach(() => {
  ({ db, sqlite } = testDatabase("loyalty"));
  ({ tueely } = testContext(config, { db }));
});

async function card(name = "Ada", phone = "416 555 0100"): Promise<LoyaltyCard> {
  const made = await makeCard(db, tueely.site, { name, phone });
  if (!made.ok) throw new Error(made.problem);
  return made.card;
}
const now = async (id: string) => (await getCard(db, { id }))!;

describe("making a card", () => {
  it("gives a code that's easy to read out, and one card to a phone", async () => {
    const ada = await card();
    expect(ada).toMatchObject({ phone: "+14165550100", stamps: 0, rewards: 0 });
    expect(ada.code).toMatch(/^[ACDEFGHJKLMNPQRTUVWXY34679]{6}$/);
    expect(await makeCard(db, tueely.site, { name: "Bea", phone: "(416) 555-0100" })).toEqual({ ok: false, problem: "taken" });
    expect(await makeCard(db, tueely.site, { name: "", phone: "416 555 0101" })).toEqual({ ok: false, problem: "name" });
    expect(await makeCard(db, tueely.site, { name: "Bea", phone: "555" })).toEqual({ ok: false, problem: "phone" });
  });

  it("opens on another phone with the number and the code together, never the number alone", async () => {
    const ada = await card();
    expect((await openCard(db, tueely.site, "416-555-0100", ` ${ada.code.toLowerCase().replace(/^(...)/, "$1 ")} `))?.id).toBe(ada.id);
    expect(await openCard(db, tueely.site, "416-555-0100", "")).toBeNull();
    expect(await openCard(db, tueely.site, "416-555-0199", ada.code)).toBeNull();
    expect(readCardCode("k7q-2mx")).toBe("K7Q2MX");
  });
});

describe("stamping", () => {
  it("turns a full card into a reward and carries the rest over", async () => {
    const { id } = await card();
    await stampCard(db, PLAN, id, 8, "Sasha");
    expect(await now(id)).toMatchObject({ stamps: 8, rewards: 0 });
    await stampCard(db, PLAN, id, 3, "Sasha");
    expect(await now(id)).toMatchObject({ stamps: 1, rewards: 1, stampsEver: 11 });
    expect(await listCardEvents(db, id)).toMatchObject([{ kind: "stamp", amount: 3, staff: "Sasha" }, { kind: "stamp", amount: 8 }]);
  });

  it("gives at least one stamp and at most a card at a time", async () => {
    const { id } = await card();
    await stampCard(db, PLAN, id, -5, "Sasha");
    expect(await now(id)).toMatchObject({ stamps: 1 });
    await stampCard(db, PLAN, id, 500, "Sasha");
    expect(await now(id)).toMatchObject({ stamps: 1, rewards: 1 });
  });

  it("gives a reward once for each full card", async () => {
    const { id } = await card();
    expect(await giveReward(db, id, "Sasha")).toBe(false);
    await stampCard(db, PLAN, id, 10, "Sasha");
    expect(await giveReward(db, id, "Sasha")).toBe(true);
    expect(await giveReward(db, id, "Sasha")).toBe(false);
    expect(await now(id)).toMatchObject({ stamps: 0, rewards: 0 });
  });

  it("takes back a slip of the finger, over the edge of a full card too", async () => {
    const { id } = await card();
    await stampCard(db, PLAN, id, 9, "Sasha");
    await stampCard(db, PLAN, id, 3, "Sasha");
    await giveReward(db, id, "Sasha");
    expect(await undoLast(db, PLAN, id)).toBe(true);
    expect(await now(id)).toMatchObject({ stamps: 2, rewards: 1 });
    expect(await undoLast(db, PLAN, id)).toBe(true);
    expect(await now(id)).toMatchObject({ stamps: 9, rewards: 0, stampsEver: 9 });
    expect(await undoLast(db, PLAN, id)).toBe(true);
    expect(await undoLast(db, PLAN, id)).toBe(false);
    expect(await now(id)).toMatchObject({ stamps: 0, rewards: 0, stampsEver: 0 });
  });
});

describe("finding a card at the counter", () => {
  it("goes by code, part of the number or the name", async () => {
    const ada = await card();
    const bea = await card("Bea 100%", "416 555 0177");
    expect((await findCards(db, ada.code.toLowerCase())).map(({ id }) => id)).toEqual([ada.id]);
    expect((await findCards(db, "0177")).map(({ id }) => id)).toEqual([bea.id]);
    expect((await findCards(db, "bea")).map(({ id }) => id)).toEqual([bea.id]);
    expect((await findCards(db, "%")).map(({ id }) => id)).toEqual([bea.id]);
    // Three digits would fit half the list.
    expect(await findCards(db, "416")).toEqual([]);
    // A scanner in the wrong box types more than D1 looks for with LIKE.
    expect(await findCards(db, "0123456789".repeat(6))).toEqual([]);
    expect(await findCards(db, "")).toHaveLength(2);
  });
});

describe("how the cards work", () => {
  it("follows the settings, and has words before there are any", async () => {
    expect(await loyaltyPlan(db, tueely.site)).toMatchObject({ stamps: 10, isChosen: false });
    await tueely.settings.set("loyalty.stamps", 8);
    await tueely.settings.set("loyalty.reward", "a free coffee");
    expect(await loyaltyPlan(db, testContext(config, { db }).tueely.site)).toMatchObject({ stamps: 8, reward: "a free coffee", isChosen: true });
  });
});

describe("the pages", () => {
  const counter = [{ id: "admin", path: "/admin/rewards", loader: admin.loader, action: admin.action, Component: () => null }];
  const SASHA = { id: "sasha", name: "Sasha", role: "staff" } as const;

  it("lets staff stamp and a manager delete", async () => {
    const { id } = await card();
    const sasha = await signedIn(config, db, SASHA);
    expect(await sasha.send(counter, "/admin/rewards", { intent: "stamp", id, amount: "2" })).toMatchObject({ actionData: { ok: true } });
    expect(await now(id)).toMatchObject({ stamps: 2 });
    expect(await sasha.send(counter, "/admin/rewards", { intent: "delete", id })).toMatchObject({ status: 403 });
    const tomas = await signedIn(config, db, { id: "tomas", name: "Tomas", role: "manager" });
    expect(await tomas.send(counter, "/admin/rewards", { intent: "delete", id })).toBeInstanceOf(Response);
    expect(rows(sqlite, "SELECT id FROM loyalty_events")).toEqual([]);
  });

  it("keeps a new card in the browser that made it", async () => {
    const { context } = testContext(config, { db });
    const page = [{ id: "join", path: "/rewards", loader: joinPage.loader, action: joinPage.action, Component: () => null }];
    const made = await renderPage(context, page, "https://demo.example/rewards", { method: "POST", body: new URLSearchParams({ name: "Ada", phone: "416 555 0100" }), headers: { Origin: "https://demo.example" } });
    expect(made).toBeInstanceOf(Response);
    const headers = (made as Response).headers;
    const [{ token }] = rows<{ token: string }>(sqlite, "SELECT token FROM loyalty_cards") as [{ token: string }];
    expect(headers.get("Location")).toBe(`/rewards/card/${token}`);
    expect(headers.get("Set-Cookie")).toMatch(new RegExp(`^tueely_card=${token};.*HttpOnly.*Secure`));
  });
});

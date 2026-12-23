// Stamp cards, from the database. Public, for a client's own pages: import
// from "tueely/loyalty/server".
import { localeRegion, normalizePhone, type ResolvedSite } from "../../core/index.js";
import { createSettings, newId, randomToken, readCookie, type Database } from "../../server/index.js";

/** How the cards work here, from the settings. */
export interface LoyaltyPlan {
  /** Stamps to fill a card. */
  readonly stamps: number;
  /** "a free coffee". */
  readonly reward: string;
  readonly rule: string;
  readonly terms: string;
  /** Whether the owner has said what the reward is. */
  readonly isChosen: boolean;
}

export async function loyaltyPlan(db: Database, site: ResolvedSite): Promise<LoyaltyPlan> {
  const settings = createSettings(db, site);
  const [stamps, reward, rule, terms] = await Promise.all([settings.get<number>("loyalty.stamps"), settings.get<string>("loyalty.reward"), settings.get<string>("loyalty.rule"), settings.get<string>("loyalty.terms")]);
  return {
    stamps: stamps && stamps >= 2 ? stamps : 10,
    reward: reward?.trim() || site.t("loyalty.anyReward"),
    rule: rule?.trim() || site.t("loyalty.anyRule"),
    terms: terms?.trim() ?? "",
    isChosen: Boolean(reward?.trim()),
  };
}

export interface LoyaltyCard {
  readonly id: string;
  readonly code: string;
  readonly token: string;
  readonly name: string;
  readonly phone: string;
  readonly stamps: number;
  readonly rewards: number;
  readonly stampsEver: number;
  readonly createdAt: string;
  readonly usedAt: string;
}

const COLUMNS = "id, code, token, name, phone, stamps, rewards, stamps_ever AS stampsEver, created_at AS createdAt, used_at AS usedAt";

/** Six letters and digits, without the ones that look or sound alike. */
export function newCardCode(): string {
  const letters = "ACDEFGHJKLMNPQRTUVWXY34679";
  return [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => letters[byte % letters.length]).join("");
}

/** What someone typed as a code: "k7q 2mx" gives "K7Q2MX". */
export const readCardCode = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type NewCard = { readonly ok: true; readonly card: LoyaltyCard } | { readonly ok: false; readonly problem: "name" | "phone" | "taken" };

export async function makeCard(db: Database, site: ResolvedSite, input: { readonly name: string; readonly phone: string }): Promise<NewCard> {
  const name = input.name.trim().slice(0, 60);
  if (!name) return { ok: false, problem: "name" };
  const phone = normalizePhone(input.phone, localeRegion(site.site.locale));
  if (!phone) return { ok: false, problem: "phone" };
  if (await db.prepare("SELECT 1 AS found FROM loyalty_cards WHERE phone = ?").bind(phone).first()) return { ok: false, problem: "taken" };
  // Two cards with the same code are one in hundreds of millions: try again if it happens.
  for (let attempt = 0; attempt < 3; attempt++) {
    const card = await db
      .prepare(`INSERT INTO loyalty_cards (id, code, token, name, phone) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING ${COLUMNS}`)
      .bind(newId(), newCardCode(), randomToken(), name, phone)
      .first<LoyaltyCard>();
    if (card) return { ok: true, card };
  }
  return { ok: false, problem: "taken" };
}

export async function getCard(db: Database, by: { readonly id: string } | { readonly token: string }): Promise<LoyaltyCard | null> {
  const [column, value] = "id" in by ? ["id", by.id] : ["token", by.token];
  return value ? db.prepare(`SELECT ${COLUMNS} FROM loyalty_cards WHERE ${column} = ?`).bind(value).first<LoyaltyCard>() : null;
}

/** Opens a card on another phone, by its number and code together. */
export async function openCard(db: Database, site: ResolvedSite, phone: string, code: string): Promise<LoyaltyCard | null> {
  const number = normalizePhone(phone, localeRegion(site.site.locale));
  return number ? db.prepare(`SELECT ${COLUMNS} FROM loyalty_cards WHERE phone = ? AND code = ?`).bind(number, readCardCode(code)).first<LoyaltyCard>() : null;
}

/** Cards by code, phone or name; with nothing to find, the ones used last. */
export async function findCards(db: Database, text: string, limit = 30): Promise<LoyaltyCard[]> {
  const digits = text.replace(/\D/g, "");
  const name = `%${text.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const { results } = text.trim()
    ? await db
        .prepare(`SELECT ${COLUMNS} FROM loyalty_cards WHERE code = ?1 OR name LIKE ?2 ESCAPE '\\' OR (length(?3) >= 4 AND phone LIKE '%' || ?3 || '%') ORDER BY code = ?1 DESC, used_at DESC LIMIT ?4`)
        .bind(readCardCode(text), name, digits, limit)
        .all<LoyaltyCard>()
    : await db.prepare(`SELECT ${COLUMNS} FROM loyalty_cards ORDER BY used_at DESC LIMIT ?`).bind(limit).all<LoyaltyCard>();
  return results.map((row) => ({ ...row }));
}

export interface CardEvent {
  readonly id: number;
  readonly kind: "stamp" | "reward";
  readonly amount: number;
  readonly staff: string;
  readonly createdAt: string;
}

export async function listCardEvents(db: Database, cardId: string, limit = 12): Promise<CardEvent[]> {
  const { results } = await db.prepare("SELECT id, kind, amount, staff, created_at AS createdAt FROM loyalty_events WHERE card_id = ? ORDER BY id DESC LIMIT ?").bind(cardId, limit).all<CardEvent>();
  return results.map((row) => ({ ...row }));
}

/**
 * Stamps a card. Each time it fills up there's a reward waiting, and the
 * rest go on a new one. D1 reads a number bound to a query as a decimal, so
 * a division has to be made whole.
 */
export async function stampCard(db: Database, plan: Pick<LoyaltyPlan, "stamps">, cardId: string, amount: number, staff: string, now = Date.now()): Promise<void> {
  const count = Math.min(Math.max(Math.trunc(amount), 1), plan.stamps);
  const at = new Date(now).toISOString();
  await db.batch([
    db
      .prepare("UPDATE loyalty_cards SET rewards = rewards + CAST((stamps + ?1) / ?2 AS INTEGER), stamps = (stamps + ?1) % ?2, stamps_ever = stamps_ever + ?1, used_at = ?3 WHERE id = ?4")
      .bind(count, plan.stamps, at, cardId),
    db.prepare("INSERT INTO loyalty_events (card_id, kind, amount, staff, created_at) SELECT id, 'stamp', ?, ?, ? FROM loyalty_cards WHERE id = ?").bind(count, staff, at, cardId),
  ]);
}

/** Uses one of the rewards waiting on a card. False when there isn't one. */
export async function giveReward(db: Database, cardId: string, staff: string, now = Date.now()): Promise<boolean> {
  const at = new Date(now).toISOString();
  const given = await db.prepare("UPDATE loyalty_cards SET rewards = rewards - 1, rewards_ever = rewards_ever + 1, used_at = ? WHERE id = ? AND rewards > 0 RETURNING id").bind(at, cardId).first();
  if (!given) return false;
  await db.prepare("INSERT INTO loyalty_events (card_id, kind, staff, created_at) VALUES (?, 'reward', ?, ?)").bind(cardId, staff, at).run();
  return true;
}

/** Takes back the last thing done to a card, for a slip of the finger. False when there's nothing. */
export async function undoLast(db: Database, plan: Pick<LoyaltyPlan, "stamps">, cardId: string): Promise<boolean> {
  const last = await db.prepare("DELETE FROM loyalty_events WHERE id = (SELECT MAX(id) FROM loyalty_events WHERE card_id = ?) RETURNING kind, amount").bind(cardId).first<Pick<CardEvent, "kind" | "amount">>();
  if (!last) return false;
  await (last.kind === "reward"
    ? db.prepare("UPDATE loyalty_cards SET rewards = rewards + 1, rewards_ever = MAX(rewards_ever - 1, 0) WHERE id = ?").bind(cardId)
    : db
        .prepare(
          `UPDATE loyalty_cards SET rewards = CAST(MAX(rewards * ?2 + stamps - ?1, 0) / ?2 AS INTEGER), stamps = MAX(rewards * ?2 + stamps - ?1, 0) % ?2,
             stamps_ever = MAX(stamps_ever - ?1, 0) WHERE id = ?3`,
        )
        .bind(last.amount, plan.stamps, cardId)
  ).run();
  return true;
}

export async function deleteCard(db: Database, id: string): Promise<void> {
  await db.batch([db.prepare("DELETE FROM loyalty_events WHERE card_id = ?").bind(id), db.prepare("DELETE FROM loyalty_cards WHERE id = ?").bind(id)]);
}

const COOKIE = "tueely_card";

/** The secret of the card this browser keeps, if any. */
export const keptCard = (request: Request): string | null => readCookie(request, COOKIE);

/** The header that keeps a card in this browser, for a bit over a year. */
export function keepCard(request: Request, token: string): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/; Max-Age=${400 * 86_400}; HttpOnly; SameSite=Lax${secure}`;
}

/** Everything the page shows about how it works, in the site's words. */
export function planWords(site: ResolvedSite, plan: LoyaltyPlan) {
  return {
    heading: site.t("loyalty.heading"),
    intro: site.t("loyalty.intro", { count: plan.stamps, reward: plan.reward }),
    rule: plan.rule,
    getCard: site.t("loyalty.getCard"),
    reward: plan.reward,
    next: site.t("loyalty.next"),
    code: site.t("loyalty.code"),
  };
}

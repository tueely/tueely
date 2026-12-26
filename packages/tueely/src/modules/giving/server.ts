// How people can support the business, from the database. Public, for a
// client's own pages: import from "tueely/giving/server".
import { currencyDigits, dateFormat, localDate, minorToDecimal, parseJson, withoutLinks, type ResolvedSite } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { formatPrice } from "../../ui/index.js";
import { EMPTY_PLAN, readAmounts, readGoals, readHelps, readWays, withAmount, withoutAmount, type GivingGoal, type GivingPlan, type WayDetail, type WayKind } from "./plan.js";

export { EMPTY_PLAN, MOST_AMOUNTS, readAmounts, readGoals, readHelps, readWays, WAY_KINDS, withAmount } from "./plan.js";
export type { GivingAmount, GivingGoal, GivingHelp, GivingPlan, GivingWay, WayDetail, WayKind } from "./plan.js";

interface PageRow {
  intro: string;
  body: string;
  image_url: string | null;
  image_alt: string;
  amounts: string;
  ways: string;
  goals: string;
  helps: string;
  note: string;
}

/** What the owner wrote. Empty until they have. */
export async function getPlan(db: Database): Promise<GivingPlan> {
  const row = await db.prepare("SELECT * FROM giving_page WHERE id = 'page'").first<PageRow>();
  if (!row) return EMPTY_PLAN;
  return {
    intro: row.intro,
    body: row.body,
    imageUrl: row.image_url,
    imageAlt: row.image_alt,
    amounts: readAmounts(parseJson(row.amounts)),
    ways: readWays(parseJson(row.ways)),
    goals: readGoals(parseJson(row.goals)),
    helps: readHelps(parseJson(row.helps)),
    note: row.note,
  };
}

export async function savePlan(db: Database, plan: GivingPlan): Promise<void> {
  const values = [plan.intro, plan.body, plan.imageUrl, plan.imageAlt, JSON.stringify(readAmounts(plan.amounts)), JSON.stringify(readWays(plan.ways)), JSON.stringify(readGoals(plan.goals)), JSON.stringify(readHelps(plan.helps)), plan.note, new Date().toISOString()];
  await db
    .prepare(
      `INSERT INTO giving_page (id, intro, body, image_url, image_alt, amounts, ways, goals, helps, note, updated_at) VALUES ('page', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET intro = excluded.intro, body = excluded.body, image_url = excluded.image_url, image_alt = excluded.image_alt, amounts = excluded.amounts,
         ways = excluded.ways, goals = excluded.goals, helps = excluded.helps, note = excluded.note, updated_at = excluded.updated_at`,
    )
    .bind(...values)
    .run();
}

/** An amount to choose, and where each payment page goes with it. */
export interface AmountView {
  readonly id: string;
  /** "$25" */
  readonly label: string;
  readonly text: string;
  /** By the way's ID. */
  readonly links: Readonly<Record<string, PayLink>>;
}

export interface PayLink {
  readonly href: string;
  /** "Give $25 with PayPal" */
  readonly label: string;
  /** The page can't be told the amount: whoever gives types it there. */
  readonly isTyped: boolean;
}

export interface WayView {
  readonly id: string;
  readonly kind: WayKind;
  readonly title: string;
  /** Markdown. */
  readonly text: string;
  readonly details: readonly WayDetail[];
  /** Without an amount. */
  readonly pay: PayLink | null;
}

export interface GoalView {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly photo: { readonly src: string; readonly alt: string } | null;
  /** 0 to 100. null for one without a target. */
  readonly percent: number | null;
  /** "$3,200" */
  readonly raised: string;
  /** "of $5,000" */
  readonly target: string | null;
  /** "Until March 3", or that it's done. */
  readonly note: string | null;
  readonly isReached: boolean;
}

export interface GivingView {
  readonly amounts: readonly AmountView[];
  /** Payment pages: what the amounts are for. */
  readonly pay: readonly WayView[];
  /** Everything else. */
  readonly ways: readonly WayView[];
  readonly goals: readonly GoalView[];
  readonly words: { readonly choose: string; readonly other: string; readonly otherText: string; readonly typed: string; readonly away: string; readonly copy: string; readonly copied: string };
}

export function givingView(site: ResolvedSite, plan: GivingPlan, now: number = Date.now()): GivingView {
  const { currency, locale, timezone } = site.site;
  const amountText = (minor: number) => formatPrice(minor, currency, locale, { round: true });
  const pay = plan.ways.filter((way) => way.on && way.kind === "link" && way.url && !site.isOff(way.url));
  const label = (way: (typeof pay)[number], amount: string) =>
    way.button ? way.button.replace(/\s*\{amount\}/g, amount ? ` ${amount}` : "").trim() : amount ? site.t("giving.giveAmountWith", { amount, way: way.title }) : site.t("giving.giveWith", { way: way.title });
  const shown = (way: (typeof plan.ways)[number]): WayView => ({
    id: way.id,
    kind: way.kind,
    title: way.title,
    text: withoutLinks(way.text, site.isOff),
    details: way.details,
    pay: way.kind === "link" && way.url ? { href: withoutAmount(way.url), label: label(way, ""), isTyped: false } : null,
  });
  return {
    amounts: plan.amounts.map((amount) => ({
      id: amount.id,
      label: amountText(amount.minor),
      text: amount.text,
      links: Object.fromEntries(
        pay.map((way) => {
          const href = withAmount(way.url, amount.minor, currency);
          return [way.id, { href: href ?? way.url, label: label(way, amountText(amount.minor)), isTyped: href === null }];
        }),
      ),
    })),
    pay: pay.map(shown),
    ways: plan.ways.filter((way) => way.on && way.kind !== "link").map(shown),
    goals: plan.goals.filter((goal) => goal.on && (!goal.endsOn || goal.endsOn >= localDate(now, timezone))).map((goal) => goalView(site, goal)),
    words: {
      choose: site.t("giving.choose"),
      other: site.t("giving.other"),
      otherText: site.t("giving.otherText"),
      typed: site.t("giving.typed"),
      away: site.t("giving.away"),
      copy: site.t("giving.copy"),
      copied: site.t("core.share.copied"),
    },
  };
}

export function goalView(site: ResolvedSite, goal: GivingGoal): GoalView {
  const { currency, locale } = site.site;
  const { targetMinor: target, raisedMinor: raised } = goal;
  const isReached = target > 0 && raised >= target;
  return {
    id: goal.id,
    title: goal.title,
    text: goal.text,
    photo: goal.photo ? { src: goal.photo, alt: goal.photoAlt } : null,
    percent: target > 0 ? Math.min(100, Math.floor((raised / target) * 100)) : null,
    raised: site.t("giving.goal.raised", { amount: formatPrice(raised, currency, locale, { whole: true }) }),
    target: target > 0 ? site.t("giving.goal.of", { amount: formatPrice(target, currency, locale, { whole: true }) }) : null,
    note: isReached
      ? site.t("giving.goal.reached")
      : goal.endsOn
        ? site.t("giving.goal.until", { date: dateFormat(locale, { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${goal.endsOn}T12:00:00Z`)) })
        : null,
    isReached,
  };
}

/** Ways to help that aren't money, without links to what's switched off. */
export function helpLinks(site: ResolvedSite, plan: GivingPlan): readonly { readonly id: string; readonly title: string; readonly text: string; readonly href: string | null }[] {
  return plan.helps.map((help) => ({ ...help, href: help.href && !site.isOff(help.href) ? help.href : null }));
}

/** An amount as someone types it in the admin: "25", or "2.50". */
export function typedAmount(minor: number, currency: string): string {
  return minor > 0 ? minorToDecimal(minor, currency).replace(new RegExp(`\\.0{${currencyDigits(currency)}}$`), "") : "";
}

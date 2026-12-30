/**
 * Sending email: a notice to the business when something comes in, and an
 * automatic reply to whoever sent it.
 *
 * With the EMAIL binding in wrangler.jsonc it goes through Cloudflare Email
 * Sending. A site that uses another service gives createTueelyHandler a
 * `mail` function that makes a sender. What someone sent is kept in the
 * database first, and the email goes after the answer: one that can't be
 * sent never loses a message, and says why on the Email page.
 *
 * The test site only writes to people who have signed in to it, so that
 * trying things there never reaches a customer.
 */
import { greetingName, isEmailAddress, isMailOn, lookPalette, LOOKS, mailHtml, mailText, paletteFrom, readLook, readMailChoices, siteOrigin, type MailChoices, type MailContent, type MailRow } from "../core/index.js";
import type { TueelyServerContext } from "./context.js";
import { newId, sha256 } from "./crypto.js";
import type { Database } from "./database.js";
import { overLimit } from "./rate-limit.js";

/** An email, ready to go. */
export interface OutgoingMail {
  readonly from: { readonly email: string; readonly name: string };
  readonly to: string | string[];
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly replyTo?: string;
}

/** What sends email. Cloudflare's `send_email` binding is one as it is. */
export interface MailSender {
  /** Sends it, or throws. An error's `code` is shown on the Email page. */
  send(mail: OutgoingMail): Promise<unknown>;
}

/** What goes in one of a module's emails. */
export interface MailToSend {
  /** An email to a visitor: their address. A notice goes to the addresses on the Email page, unless this gives others. */
  readonly to?: string | readonly string[] | null | undefined;
  /** A notice: the visitor's address, so that a reply reaches them. */
  readonly replyTo?: string | null | undefined;
  /** Wording key for another subject than its own. */
  readonly subject?: string | undefined;
  /** Fills in the subject and the words: { name: "Sam" }. */
  readonly values?: Readonly<Record<string, string | number>> | undefined;
  /** What the visitor said they're called. A reply starts with it when it's plainly a name. */
  readonly name?: string | null | undefined;
  /** Facts, in order. One without a value is left out. */
  readonly rows?: readonly { readonly label: string; readonly value: string | null | undefined }[] | undefined;
  /** What someone wrote. Only for notices. */
  readonly quote?: string | null | undefined;
  /** The page its button opens: site.href("enquiries.inbox"). */
  readonly href?: string | undefined;
  /** Words to use instead of its own and the owner's. */
  readonly text?: string | undefined;
}

const DAY = 86_400_000;
/** How long the log of what was sent is kept. */
const KEEP_DAYS = 30;
/** At most this many a day in all, so that a flood of forms can't run up a bill. */
const MOST_A_DAY = 400;
/** Automatic replies to one address in a day. More would be someone using the site to bother them. */
const MOST_REPLIES = 5;

/** What sends this site's email, or null when it has nothing to send with. */
export function mailSender({ site, env, mailer }: Pick<TueelyServerContext, "site" | "env" | "mailer">): MailSender | null {
  if (!site.mail) return null;
  if (mailer) return mailer;
  const binding = env["EMAIL"] as Partial<MailSender> | null | undefined;
  return typeof binding?.send === "function" ? (binding as MailSender) : null;
}

/** Where notices go: the addresses on the Email page, else the business's own. */
export function noticeAddresses({ site }: Pick<TueelyServerContext, "site">, choices: Pick<MailChoices, "to">): readonly string[] {
  if (choices.to.length > 0) return choices.to;
  return site.site.contact?.email ? [site.site.contact.email] : [];
}

/**
 * Sends one of a module's emails, if the site sends email and the owner has
 * it on. Returns at once: it goes after the page has been answered.
 *
 *   sendMail(tueely, "enquiries.received", { replyTo: email, values: { name }, quote: message });
 */
export function sendMail(tueely: TueelyServerContext, key: string, mail: MailToSend): void {
  if (!mailSender(tueely)) return;
  tueely.waitUntil(deliver(tueely, key, mail).catch((error: unknown) => console.error(`The email "${key}" couldn't be made:`, error)));
}

/** Whether one of the emails goes out: for a page that says what happens next. */
export async function isMailSent(tueely: TueelyServerContext, key: string): Promise<boolean> {
  const definition = tueely.site.mails.get(key);
  return definition !== undefined && mailSender(tueely) !== null && isMailOn(definition, readMailChoices(await tueely.settings.get<unknown>("core.mail")));
}

async function deliver(tueely: TueelyServerContext, key: string, mail: MailToSend): Promise<void> {
  const { site, settings, db } = tueely;
  const definition = site.mails.get(key);
  if (!definition) throw new Error(`No module of this site sends "${key}".`);
  const choices = readMailChoices(await settings.get<unknown>("core.mail"));
  if (!isMailOn(definition, choices)) return;
  const toVisitor = definition.to === "visitor";
  // The mail service turns down a whole email for one address it can't read.
  const given = [mail.to ?? []].flat().filter(isEmailAddress);
  const to = toVisitor || given.length > 0 ? given : noticeAddresses(tueely, choices);
  const replyTo = mail.replyTo && isEmailAddress(mail.replyTo) ? mail.replyTo : undefined;
  if (to.length === 0) return;
  if (toVisitor && (await overLimit(db, { bucket: "core.mail", key: await sha256(to.join()), limit: MOST_REPLIES, windowMinutes: 1440 }))) return;

  const values = mail.values ?? {};
  const subject = site.t(mail.subject ?? definition.subject, values);
  const origin = siteOrigin(site, tueely.origin);
  const greeting = toVisitor ? greetingName(mail.name) : null;
  const words = mail.text ?? choices.texts[key] ?? (definition.text ? site.t(definition.text, values) : "");
  await sendAndNote(tueely, key, to, subject, {
    title: subject,
    text: [greeting ? site.t("core.mail.hello", { name: greeting }) : "", words].filter(Boolean).join("\n\n"),
    rows: (mail.rows ?? []).filter((row): row is MailRow => Boolean(row.value?.trim())),
    quote: toVisitor ? undefined : (mail.quote ?? undefined),
    button: mail.href && definition.button && origin ? { href: new URL(mail.href, origin).href, label: site.t(definition.button) } : undefined,
    foot: toVisitor ? visitorFoot(tueely) : [replyTo ? site.t("core.mail.replyTo", { email: replyTo }) : "", site.t("core.mail.whyBusiness", { site: site.site.name })].filter(Boolean),
  }, toVisitor ? (site.site.contact?.email ?? noticeAddresses(tueely, choices)[0]) : replyTo);
}

/** How to reach the business, for the foot of an email to a visitor. */
function visitorFoot({ site }: TueelyServerContext): string[] {
  const { name, contact } = site.site;
  const address = contact?.address ? [contact.address.street, contact.address.city].filter(Boolean).join(", ") : "";
  return [[name, address].filter(Boolean).join(", "), [contact?.phone, contact?.email].filter(Boolean).join(", "), site.t("core.mail.whyVisitor")].filter(Boolean);
}

/** Sends the Email page's test, and says how it went. */
export async function sendTestMail(tueely: TueelyServerContext, to: readonly string[]): Promise<string | null> {
  const { site } = tueely;
  const subject = site.t("core.mail.testSubject", { site: site.site.name });
  return sendAndNote(tueely, "core.test", to, subject, { title: subject, text: site.t("core.mail.testText"), foot: [site.t("core.mail.whyBusiness", { site: site.site.name })] });
}

/** Those of these addresses that somebody has signed in to the admin with. */
async function peopleHere(db: Database, addresses: readonly string[]): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT email FROM core_staff WHERE google_id IS NOT NULL AND email IN (SELECT lower(value) FROM json_each(?))")
    .bind(JSON.stringify(addresses))
    .all<{ email: string }>();
  const known = new Set(results.map((row) => row.email));
  return addresses.filter((address) => known.has(address.toLowerCase()));
}

/** Sends one email and notes how it went. Gives what went wrong, or null. */
async function sendAndNote(tueely: TueelyServerContext, key: string, all: readonly string[], subject: string, content: MailContent, replyTo?: string): Promise<string | null> {
  const { site, settings, db } = tueely;
  const sender = mailSender(tueely);
  const title = subject.replace(/\s+/g, " ").trim().slice(0, 160);
  const allowed = site.env === "dev" ? await peopleHere(db, all) : all;
  const to = allowed.length > 0 ? allowed : all;
  let problem: string | null = null;
  if (!sender) problem = "E_NOT_SET_UP";
  else if (allowed.length === 0) problem = "E_TEST_SITE";
  else if (await overLimit(db, { bucket: "core.mail", key: "all", limit: MOST_A_DAY, windowMinutes: 1440 })) problem = "E_SITE_LIMIT";
  else {
    const look = readLook(await settings.get<unknown>("core.look"));
    const palette = lookPalette(look) ?? (site.site.themeColor ? paletteFrom(site.site.themeColor) : LOOKS.marigold);
    try {
      await sender.send({
        from: { email: site.mail!.from, name: site.site.name },
        to: to.length === 1 ? to[0]! : [...to],
        subject: title,
        text: mailText(content),
        html: mailHtml(content, { name: site.site.name, locale: site.site.locale, palette }),
        ...(replyTo ? { replyTo } : {}),
      });
    } catch (error) {
      problem = problemCode(error);
      console.error(`The email "${key}" couldn't be sent:`, error);
    }
  }
  await noteMail(db, { mail: key, recipients: to.join(", "), subject: title, problem });
  return problem;
}

/** The mail service's own code for what went wrong, else the start of what it said. */
function problemCode(error: unknown): string {
  const { code, message } = (typeof error === "object" && error !== null ? error : {}) as { code?: unknown; message?: unknown };
  return (typeof code === "string" && code ? code : typeof message === "string" && message ? message : String(error)).slice(0, 300);
}

/** An email that was sent, or couldn't be. */
export interface SentMail {
  readonly id: string;
  readonly mail: string;
  readonly recipients: string;
  readonly subject: string;
  readonly problem: string | null;
  readonly createdAt: string;
}

async function noteMail(db: Database, { mail, recipients, subject, problem }: Omit<SentMail, "id" | "createdAt">, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO core_mail (id, mail, recipients, subject, problem, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newId(), mail, recipients, subject, problem, new Date(now).toISOString()),
    db.prepare("DELETE FROM core_mail WHERE created_at < ?").bind(new Date(now - KEEP_DAYS * DAY).toISOString()),
  ]);
}

/** The latest emails, newest first. */
export async function listMail(db: Database, limit = 40): Promise<SentMail[]> {
  const { results } = await db.prepare("SELECT id, mail, recipients, subject, problem, created_at AS createdAt FROM core_mail ORDER BY created_at DESC, id LIMIT ?").bind(limit).all<SentMail>();
  return results;
}

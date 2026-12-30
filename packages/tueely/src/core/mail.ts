/**
 * Email the site sends: which emails there are, what the owner chose about
 * them on the Email page, and what one looks like. Everything here is plain
 * functions, so it can be shown and tested without sending anything.
 * Sending is in server/mail.ts.
 */
import type { Palette } from "./look.js";

/** In the site's config. A site without it sends no email. */
export interface MailConfig {
  /**
   * The address the site's email comes from: "noreply@example.com". Its
   * domain has to be set up for sending, and can be another one than the
   * site's own: see docs/EMAIL.md in tueely/tueely.
   */
  readonly from: string;
}

/** An email a module can send. */
export interface ModuleMail {
  /** Starts with the module's name: "enquiries.received". */
  readonly key: string;
  /** "business" is a notice to whoever runs the place. "visitor" goes to the person who filled something in. */
  readonly to: "business" | "visitor";
  /** Wording key for when it's sent, on the Email page: "Someone sends a message". */
  readonly label: string;
  /** Wording key for its subject, which is also the line at the top. */
  readonly subject: string;
  /** Wording key for what it says. The owner can write their own words for one to a visitor. */
  readonly text?: string;
  /** Wording key for its button, when there's a page to open. */
  readonly button?: string;
  /** Whether it's sent until the owner says otherwise. Default: a notice to the business is, one to a visitor isn't. */
  readonly on?: boolean;
}

/** What the owner chose on the Email page, stored in the setting "core.mail". */
export interface MailChoices {
  /** Where notices go. Empty means the business's own email address. */
  readonly to: readonly string[];
  /** Emails switched on or off, by key. One that isn't here is as its module says. */
  readonly on: Readonly<Record<string, boolean>>;
  /** The owner's own words for an email to a visitor, by key. */
  readonly texts: Readonly<Record<string, string>>;
}

/** The most addresses notices go to. */
export const MOST_MAIL_ADDRESSES = 5;
/** The longest an owner's own words can be. */
export const LONGEST_MAIL_TEXT = 2000;

// An apostrophe is fine before the @: o'brien@example.com is a real kind of address.
const ADDRESS = /^[^\s@<>",;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]{2,}$/;

/** Whether something typed looks like one email address. */
export function isEmailAddress(text: string): boolean {
  return text.length <= 254 && ADDRESS.test(text);
}

/** Reads what's stored, keeping only the parts that make sense. */
export function readMailChoices(value: unknown): MailChoices {
  const { to, on, texts } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const entries = (from: unknown) => (typeof from === "object" && from !== null ? Object.entries(from) : []);
  return {
    to: Array.isArray(to) ? to.filter((entry): entry is string => typeof entry === "string" && isEmailAddress(entry)).slice(0, MOST_MAIL_ADDRESSES) : [],
    on: Object.fromEntries(entries(on).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean")),
    texts: Object.fromEntries(entries(texts).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim() !== "")),
  };
}

/** Whether an email is sent: as the owner chose, else as its module says. */
export function isMailOn(mail: Pick<ModuleMail, "key" | "to" | "on">, choices: Pick<MailChoices, "on">): boolean {
  return choices.on[mail.key] ?? mail.on ?? mail.to === "business";
}

/**
 * A first name to greet someone by, or null when what they typed isn't
 * plainly one. An automatic reply goes to an address nobody has checked, so
 * it never repeats anything someone could have put a message in.
 */
export function greetingName(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return /^\p{L}[\p{L}\p{M}'’-]{1,23}$/u.test(first) ? first : null;
}

/** A fact in an email: "Phone", "+1 416 555 0100". */
export interface MailRow {
  readonly label: string;
  readonly value: string;
}

/** What an email says. */
export interface MailContent {
  /** The line at the top. */
  readonly title: string;
  /** Paragraphs, with an empty line between them. */
  readonly text?: string | undefined;
  readonly rows?: readonly MailRow[] | undefined;
  /** What someone wrote, set apart from the site's own words. */
  readonly quote?: string | undefined;
  readonly button?: { readonly href: string; readonly label: string } | undefined;
  /** Small lines at the end: how to reply, how to reach the business. */
  readonly foot?: readonly string[] | undefined;
}

/** How it's dressed: the business's name and colours. */
export interface MailLook {
  readonly name: string;
  readonly locale: string;
  readonly palette: Pick<Palette, "background" | "foreground" | "muted" | "mutedForeground" | "primary" | "primaryForeground" | "ink" | "inkForeground" | "border">;
}

const paragraphs = (text: string) => text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);

/** An email as plain text, for whoever reads theirs that way. */
export function mailText({ title, text, rows = [], quote, button, foot = [] }: MailContent): string {
  const parts = [
    title,
    ...(text ? paragraphs(text) : []),
    rows.map(({ label, value }) => (value.includes("\n") ? `${label}:\n${value}` : `${label}: ${value}`)).join("\n"),
    quote ? quote.trim().split("\n").map((line) => `> ${line}`).join("\n") : "",
    button ? `${button.label}: ${button.href}` : "",
    foot.length > 0 ? `--\n${foot.join("\n")}` : "",
  ];
  return `${parts.filter(Boolean).join("\n\n")}\n`;
}

/**
 * An email as a page. Mail apps know little of what browsers do: it's laid
 * out with tables, every style is on its own element, and the typeface is
 * one everyone has.
 */
export function mailHtml(content: MailContent, { name, locale, palette }: MailLook): string {
  const { title, text, rows = [], quote, button, foot = [] } = content;
  const { background, foreground, muted, mutedForeground, primary, primaryForeground, ink, inkForeground, border } = palette;
  const font = "font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif";
  const lines = (value: string) => escapeHtml(value).replace(/\n/g, "<br>");
  const say = (value: string, style = "") => paragraphs(value).map((part) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;${style}">${lines(part)}</p>`).join("");
  const facts = rows
    .map(
      ({ label, value }, index) =>
        `<tr><td valign="top" style="padding:11px 20px 11px 0;${index > 0 ? `border-top:1px solid ${border};` : ""}font-size:14px;line-height:1.5;color:${mutedForeground};width:34%">${lines(label)}</td>` +
        `<td valign="top" style="padding:11px 0;${index > 0 ? `border-top:1px solid ${border};` : ""}font-size:15px;line-height:1.5;font-weight:600;word-break:break-word">${lines(value)}</td></tr>`,
    )
    .join("");
  const blocks = [
    `<h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.01em">${lines(title)}</h1>`,
    text ? say(text) : "",
    facts ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;border-top:2px solid ${foreground};border-bottom:1px solid ${border}">${facts}</table>` : "",
    quote ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px"><tr><td style="background:${muted};border-radius:10px;padding:18px 20px 2px">${say(quote)}</td></tr></table>` : "",
    button
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 10px"><tr><td bgcolor="${primary}" style="border-radius:9px"><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:14px 24px;font-size:15px;line-height:1.2;font-weight:700;color:${primaryForeground};text-decoration:none">${escapeHtml(button.label)}</a></td></tr></table>`
      : "",
  ];
  const small = foot.map((line) => `<p style="margin:0 0 6px;font-size:13px;line-height:1.55;color:${mutedForeground}">${lines(line)}</p>`).join("");
  return (
    `<!doctype html><html lang="${escapeHtml(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head>` +
    `<body style="margin:0;padding:0;background:${muted};color:${foreground};${font}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${muted}"><tr><td align="center" style="padding:28px 14px 36px">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left;color:${foreground};${font}">` +
    `<tr><td style="background:${ink};color:${inkForeground};border-radius:14px 14px 0 0;padding:17px 28px;font-size:16px;line-height:1.3;font-weight:700">${escapeHtml(name)}</td></tr>` +
    `<tr><td style="background:${background};padding:30px 28px 22px">${blocks.join("")}</td></tr>` +
    `<tr><td style="background:${background};border-top:1px solid ${border};border-radius:0 0 14px 14px;padding:18px 28px 14px">${small}</td></tr>` +
    `</table></td></tr></table></body></html>`
  );
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

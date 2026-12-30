// Module shape.
import { defineModule, type ModuleNavLink, type ModuleRoute, type SettingDefinition } from "../../core/index.js";
import type { Database } from "../../server/index.js";

/** Options a site can pass in its config: `enquiries({ ... })`. */
export interface EnquiriesOptions {
  /** A second form asking for a quote, with the date and how many people: catering, a big order, a job. */
  readonly quotes?: boolean;
}

const page = (file: string) => `dist/modules/enquiries/routes/${file}.js`;
const section = "enquiries.section";

/**
 * Messages from the website: a contact form and, as an option, a form
 * asking for a quote. Each lands in the admin for staff to answer by phone
 * or email and mark replied. On a site that sends email, it goes to the
 * business too, and the owner can switch on an automatic reply.
 */
export function enquiries(options: EnquiriesOptions = {}) {
  const routes: ModuleRoute[] = [
    { id: "enquiries.contact", path: "contact", file: page("contact") },
    ...(options.quotes ? [{ id: "enquiries.quote", path: "quote", file: page("quote") }] : []),
    { id: "enquiries.inbox", path: "admin/enquiries", file: page("admin-enquiries"), area: "admin" },
  ];
  const nav: ModuleNavLink[] = [
    ...(options.quotes ? [{ route: "enquiries.quote", label: "enquiries.quote.title" }] : []),
    { route: "enquiries.contact", label: "enquiries.contact.title" },
  ];
  const settings: Record<string, SettingDefinition> = {
    "enquiries.open": { default: true, label: "enquiries.setting.open", hint: "enquiries.setting.openHint", section },
    ...(options.quotes
      ? { "enquiries.quoteNote": { default: "", label: "enquiries.setting.quoteNote", hint: "enquiries.setting.quoteNoteHint", section, input: { kind: "text", maxLength: 500, multiline: true } } }
      : {}),
  };
  return defineModule({
    name: "enquiries",
    title: "enquiries.admin.title",
    about: options.quotes ? "enquiries.aboutQuotes" : "enquiries.about",
    icon: "message",
    package: "tueely",
    options,
    settings,
    permissions: { "enquiries.manage": { label: "enquiries.permission.manage", roles: ["manager", "staff"] } },
    routes,
    nav,
    action: { route: "enquiries.contact", label: "enquiries.action", standIn: 2 },
    adminNav: [
      {
        route: "enquiries.inbox",
        label: "enquiries.admin.title",
        description: "enquiries.admin.about",
        also: "enquiries.admin.also",
        permission: "enquiries.manage",
        group: "day",
        icon: "message",
        countLabel: "enquiries.admin.toAnswer",
        count: async (db: Database) => (await db.prepare("SELECT COUNT(*) AS count FROM enquiries_messages WHERE status = 'new'").first<{ count: number }>())?.count ?? 0,
      },
    ],
    mails: [
      { key: "enquiries.received", to: "business", label: "enquiries.mail.received", subject: "enquiries.mail.subject.message", button: "enquiries.mail.open" },
      { key: "enquiries.reply", to: "visitor", label: "enquiries.mail.received", subject: "enquiries.mail.replySubject", text: "enquiries.mail.replyText" },
    ],
    // What's on it is the business's own details, and its hours.
    editors: { "enquiries.contact": { route: "core.business", permission: "core.business" } },
    migrations: "migrations/enquiries",
    stays: ["enquiries_messages"],
    vocabulary: ENQUIRIES_VOCABULARY,
  });
}

export const ENQUIRIES_VOCABULARY = {
  "enquiries.about": "A contact form on your website. Every message waits in one place until someone answers it.",
  "enquiries.aboutQuotes": "A contact form, and one to ask for a price. Every message waits in one place until someone answers it.",
  "enquiries.option.quotes": "Asking for a price",
  "enquiries.option.quotesAbout": "A second form, for catering, a big order or a job, with the date and how many.",
  "enquiries.contact.title": "Contact",
  "enquiries.action": "Get in touch",
  "enquiries.contact.intro": "Send us a message and we'll get back to you.",
  "enquiries.quote.title": "Get a quote",
  "enquiries.quote.intro": "Tell us what you need and when, and we'll get back to you with a price.",
  "enquiries.name": "Your name",
  "enquiries.phone": "Phone",
  "enquiries.email": "Email",
  "enquiries.reachHint": "A phone number or an email, so we can reply.",
  "enquiries.message": "Message",
  "enquiries.details": "What do you need?",
  "enquiries.date": "Date (optional)",
  "enquiries.guests": "How many people (optional)",
  "enquiries.send": "Send",
  "enquiries.sending": "Sending…",
  "enquiries.sent": "Thanks, {name}. We've got your message and we'll get back to you soon.",
  "enquiries.sentTitle": "Message sent",
  "enquiries.thanks": "Thanks. We've got your message and we'll get back to you soon.",
  "enquiries.sendAnother": "Send another",
  "enquiries.closed": "We're not taking messages on the website right now. Please call or email us.",
  "enquiries.findUs": "Find us",
  "enquiries.aboutLine": "About: {subject}",

  "enquiries.problem.name": "Please enter your name.",
  "enquiries.problem.reach": "Please leave a phone number or an email so we can reply.",
  "enquiries.problem.phone": "That phone number doesn't look right.",
  "enquiries.problem.email": "That email address doesn't look right.",
  "enquiries.problem.message": "Please write a message.",
  "enquiries.problem.date": "Choose a date in the next year.",
  "enquiries.problem.guests": "Enter how many people, as a number.",
  "enquiries.problem.tooMany": "That's a lot of messages at once. Please call us instead.",
  "enquiries.problem.closed": "We're not taking messages on the website right now.",

  "enquiries.admin.title": "Messages",
  "enquiries.admin.about": "Messages and requests for a quote from the website.",
  "enquiries.admin.also": "messages, contact, questions, quotes, enquiries, inbox",
  "enquiries.admin.intro": "Messages from the website. Reply by phone or email, then mark them here. Nothing is sent automatically.",
  "enquiries.admin.introMail": "Messages from the website. Reply by phone or email, then mark them here. People who leave an email get your automatic reply at once.",
  "enquiries.admin.toAnswer": "Messages to answer",
  "enquiries.admin.view.new": "To answer",
  "enquiries.admin.view.replied": "Replied",
  "enquiries.admin.view.all": "All",
  "enquiries.admin.empty.new": "No new messages.",
  "enquiries.admin.empty.replied": "Nothing marked replied yet.",
  "enquiries.admin.empty.all": "No messages yet.",
  "enquiries.admin.kind.message": "Message",
  "enquiries.admin.kind.quote": "Quote",
  "enquiries.admin.event": "For {date}",
  "enquiries.admin.guests": "{count} people",
  "enquiries.admin.guestsOne": "1 person",
  "enquiries.admin.replied": "Mark replied",
  "enquiries.admin.close": "Close",
  "enquiries.admin.reopen": "Back to new",
  "enquiries.admin.call": "Call",
  "enquiries.admin.emailBack": "Email",
  "enquiries.admin.subject": "Your message to {site}",
  "enquiries.admin.note": "Staff note",
  "enquiries.admin.noteHint": "Only staff see this.",
  "enquiries.admin.saveNote": "Save note",
  "enquiries.admin.received": "Sent {when}",
  "enquiries.admin.changed": "Someone else just changed this message. The list now shows the latest.",
  "enquiries.admin.saved": "Saved.",
  "enquiries.admin.showing": "Showing the latest {count}.",

  "enquiries.status.new": "New",
  "enquiries.status.replied": "Replied",
  "enquiries.status.closed": "Closed",
  "enquiries.activity.status": "Marked {name}'s message {status}",

  "enquiries.mail.received": "Someone sends a message",
  "enquiries.mail.subject.message": "New message from {name}",
  "enquiries.mail.subject.quote": "{name} is asking for a price",
  "enquiries.mail.open": "Open it in the admin",
  "enquiries.mail.date": "Date",
  "enquiries.mail.guests": "How many",
  "enquiries.mail.replySubject": "We've got your message",
  "enquiries.mail.replyText": "Thanks for writing. We read every message, and we'll get back to you as soon as we can.",

  "enquiries.permission.manage": "Answer messages from the website",
  "enquiries.section": "Messages",
  "enquiries.setting.open": "Take messages on the website",
  "enquiries.setting.openHint": "Switch off to show the contact details only.",
  "enquiries.setting.quoteNote": "Note on the quote page",
  "enquiries.setting.quoteNoteHint": "Shown above the form, such as how much notice you need.",
} as const;

// Module shape.
import { defineModule, type SettingDefinition } from "../../core/index.js";
import type { Database } from "../../server/index.js";

const page = (file: string) => `dist/modules/bookings/routes/${file}.js`;

const section = "bookings.section";

const SETTINGS: Record<string, SettingDefinition> = {
  "bookings.open": { default: true, label: "bookings.setting.open", hint: "bookings.setting.openHint", section },
  "bookings.maxParty": { default: 20, label: "bookings.setting.maxParty", section, input: { kind: "number", min: 1, max: 500 } },
  "bookings.daysAhead": { default: 60, label: "bookings.setting.daysAhead", section, input: { kind: "number", min: 1, max: 365, unit: "core.unit.days" } },
  "bookings.noticeMinutes": { default: 30, label: "bookings.setting.noticeMinutes", hint: "bookings.setting.noticeMinutesHint", section, input: { kind: "number", min: 0, max: 2880, unit: "core.unit.minutes" } },
  "bookings.lastMinutes": { default: 60, label: "bookings.setting.lastMinutes", hint: "bookings.setting.lastMinutesHint", section, input: { kind: "number", min: 0, max: 600, unit: "core.unit.minutes" } },
  "bookings.slotMinutes": { default: 15, label: "bookings.setting.slotMinutes", section, input: { kind: "number", min: 5, max: 120, unit: "core.unit.minutes" } },
  "bookings.note": { default: "", label: "bookings.setting.note", hint: "bookings.setting.noteHint", section, input: { kind: "text", maxLength: 500, multiline: true } },
};

/**
 * Requests to book: a table, an appointment. Guests choose a day, a time
 * inside the opening hours and how many people; staff call them back and
 * mark the request confirmed or declined. Nothing is sent to the guest
 * automatically, so the form says the business will be in touch.
 */
export function bookings() {
  return defineModule({
    name: "bookings",
    package: "tueely",
    settings: SETTINGS,
    permissions: { "bookings.manage": { label: "bookings.permission.manage", roles: ["manager", "staff"] } },
    routes: [
      { id: "bookings.index", path: "book", file: page("book") },
      { id: "bookings.inbox", path: "admin/bookings", file: page("admin-bookings"), area: "admin" },
    ],
    nav: [{ route: "bookings.index", label: "bookings.title" }],
    adminNav: [
      {
        route: "bookings.inbox",
        label: "bookings.admin.title",
        description: "bookings.admin.about",
        permission: "bookings.manage",
        count: async (db: Database) => (await db.prepare("SELECT COUNT(*) AS count FROM bookings_requests WHERE status = 'new'").first<{ count: number }>())?.count ?? 0,
      },
    ],
    migrations: "migrations/bookings",
    vocabulary: BOOKINGS_VOCABULARY,
  });
}

export const BOOKINGS_VOCABULARY = {
  "bookings.title": "Book",
  "bookings.intro": "Tell us when you'd like to come and how many of you there'll be. We'll call or email you to confirm.",
  "bookings.name": "Your name",
  "bookings.phone": "Phone",
  "bookings.phoneHint": "We call this number to confirm.",
  "bookings.email": "Email (optional)",
  "bookings.party": "How many people",
  "bookings.date": "Day",
  "bookings.time": "Time",
  "bookings.chooseTime": "Choose a time",
  "bookings.closedThatDay": "We're closed that day. Please choose another.",
  "bookings.noTimesLeft": "No times left that day. Please choose another.",
  "bookings.notes": "Anything we should know? (optional)",
  "bookings.notesHint": "A high chair, a birthday, an allergy.",
  "bookings.send": "Send request",
  "bookings.sending": "Sending…",
  "bookings.sent": "Thanks, {name}. We've got your request for {party} on {when}, and we'll be in touch to confirm.",
  "bookings.sentAgain": "Make another request",
  "bookings.thanks": "Thanks. We've got your request, and we'll be in touch to confirm.",
  "bookings.closed": "We're not taking booking requests online right now. Please call us.",
  "bookings.noHours": "Booking requests open once the opening hours are set.",
  "bookings.callUs": "Or call us: {phone}",
  "bookings.today": "Today",
  "bookings.tomorrow": "Tomorrow",
  "bookings.partyOne": "1 person",
  "bookings.partyMany": "{count} people",

  "bookings.problem.name": "Please enter your name.",
  "bookings.problem.phone": "Please enter a phone number we can call.",
  "bookings.problem.email": "That email address doesn't look right.",
  "bookings.problem.party": "Choose how many people, from 1 to {max}. For bigger groups, please call us.",
  "bookings.problem.date": "Choose a day in the next {days} days.",
  "bookings.problem.closedDay": "We're closed that day. Please choose another.",
  "bookings.problem.time": "Choose one of the times offered for that day.",
  "bookings.problem.tooMany": "That's a lot of requests at once. Please call us instead.",
  "bookings.problem.closed": "We're not taking booking requests online right now.",

  "bookings.admin.title": "Bookings",
  "bookings.admin.about": "Requests to book from the website: call or email back, then mark each one.",
  "bookings.admin.intro": "Requests from the website. Call or email the guest, then mark the request here. Guests aren't told automatically.",
  "bookings.admin.view.new": "To answer",
  "bookings.admin.view.upcoming": "Confirmed",
  "bookings.admin.view.all": "All",
  "bookings.admin.empty.new": "No new requests.",
  "bookings.admin.empty.upcoming": "No confirmed bookings coming up.",
  "bookings.admin.empty.all": "No requests yet.",
  "bookings.admin.confirm": "Confirm",
  "bookings.admin.decline": "Decline",
  "bookings.admin.done": "Done",
  "bookings.admin.cancel": "Cancelled",
  "bookings.admin.reopen": "Back to new",
  "bookings.admin.note": "Staff note",
  "bookings.admin.noteHint": "Only staff see this.",
  "bookings.admin.saveNote": "Save note",
  "bookings.admin.received": "Sent {when}",
  "bookings.admin.changed": "Someone else just changed this request. The list now shows the latest.",
  "bookings.admin.saved": "Saved.",
  "bookings.admin.today": "Today's bookings",
  "bookings.admin.call": "Call",
  "bookings.admin.emailGuest": "Email",
  "bookings.admin.showing": "Showing the latest {count}.",

  "bookings.status.new": "New",
  "bookings.status.confirmed": "Confirmed",
  "bookings.status.declined": "Declined",
  "bookings.status.cancelled": "Cancelled",
  "bookings.status.done": "Done",

  "bookings.activity.status": "Marked {name}'s booking for {when} {status}",

  "bookings.permission.manage": "Answer booking requests",
  "bookings.section": "Bookings",
  "bookings.setting.open": "Take booking requests on the website",
  "bookings.setting.openHint": "Switch off to show a message asking people to call instead.",
  "bookings.setting.maxParty": "Most people in one request",
  "bookings.setting.daysAhead": "How far ahead people can book",
  "bookings.setting.noticeMinutes": "Least notice",
  "bookings.setting.noticeMinutesHint": "How soon the earliest time offered is.",
  "bookings.setting.lastMinutes": "Last booking before closing",
  "bookings.setting.lastMinutesHint": "With 60, a place that closes at 10 p.m. offers 9 p.m. last.",
  "bookings.setting.slotMinutes": "Times offered every",
  "bookings.setting.note": "Note on the booking page",
  "bookings.setting.noteHint": "Shown above the form, such as \"For groups over 20, ask about catering.\"",
} as const;

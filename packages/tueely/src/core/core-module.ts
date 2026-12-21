/**
 * What core adds to every site: its wording and settings, and, when the
 * site config turns the admin on, the admin's own pages and permissions.
 * Written like a module so the site resolves it the same way, but it's not
 * one: core always runs, and nobody lists it.
 */
import type { AdminNavLink, ModuleRoute, SettingDefinition } from "./module.js";
import type { PermissionDefinition } from "./permissions.js";
import type { Vocabulary } from "./vocabulary.js";

/** Where the admin lives. Module admin pages go under it: "admin/orders". */
export const ADMIN_PATH = "admin";

const page = (file: string) => `dist/admin/routes/${file}.js`;

export const CORE_ROUTES: readonly ModuleRoute[] = [
  { id: "core.signIn", path: "admin/sign-in", file: page("sign-in"), area: "staff" },
  { id: "core.signOut", path: "admin/sign-out", file: page("sign-out"), area: "api" },
  { id: "core.google", path: "admin/auth/google", file: page("google"), area: "api" },
  { id: "core.admin", path: "admin", file: page("home"), area: "admin" },
  { id: "core.team", path: "admin/team", file: page("team"), area: "admin" },
  { id: "core.hours", path: "admin/hours", file: page("hours"), area: "admin" },
  { id: "core.settings", path: "admin/settings", file: page("settings"), area: "admin" },
  { id: "core.activity", path: "admin/activity", file: page("activity"), area: "admin" },
  { id: "core.media", path: "media/*", file: page("media"), area: "api" },
];

/** The admin's own frame, around every admin-area page. Not a page itself. */
export const ADMIN_LAYOUT_FILE = page("layout");

export const CORE_PERMISSIONS: Readonly<Record<string, PermissionDefinition>> = {
  "core.team": { label: "core.permission.team" },
  "core.hours": { label: "core.permission.hours", roles: ["manager"] },
  "core.settings": { label: "core.permission.settings", roles: ["manager"] },
  "core.activity": { label: "core.permission.activity", roles: ["manager"] },
};

export const CORE_ADMIN_NAV: readonly AdminNavLink[] = [
  { route: "core.hours", label: "core.admin.hours", description: "core.admin.hoursAbout", permission: "core.hours" },
  { route: "core.settings", label: "core.admin.settings", description: "core.admin.settingsAbout", permission: "core.settings" },
  { route: "core.team", label: "core.admin.team", description: "core.admin.teamAbout", permission: "core.team" },
  { route: "core.activity", label: "core.admin.activity", description: "core.admin.activityAbout", permission: "core.activity" },
];

export const CORE_SETTINGS: Readonly<Record<string, SettingDefinition>> = {
  "core.announcement": {
    default: "",
    description: "A short notice across the top of every page. Empty shows nothing.",
    label: "core.setting.announcement",
    hint: "core.setting.announcementHint",
    section: "core.setting.website",
    input: { kind: "text", maxLength: 280 },
  },
  "core.hours": {
    default: null,
    description: "The weekly hours, as the owner set them in the admin. null keeps the hours in the site config.",
  },
  "core.specialHours": {
    default: [],
    description: "Dates whose hours differ from the week: [{ date, hours, note }].",
  },
  "core.permissions": {
    default: {},
    description: "What each role may do, as the owner set it on the team page. A role left out keeps the defaults.",
  },
};

// Core's wording, the first layer: modules, the preset and the site can
// change any of it with the same keys. {time}, {day} and the like are filled in.
export const CORE_VOCABULARY: Vocabulary = {
  "core.hours": "Opening hours",
  "core.openNow": "Open now",
  "core.closedNow": "Closed now",
  "core.until": "until {time}",
  "core.opensToday": "opens today at {time}",
  "core.opensTomorrow": "opens tomorrow at {time}",
  "core.opensOn": "opens {day} at {time}",
  "core.closed": "Closed",
  "core.openAllDay": "Open 24 hours",
  "core.hoursChanges": "Changes to our hours",
  "core.contact": "Contact",
  "core.address": "Address",
  "core.phone": "Phone",
  "core.email": "Email",
  "core.directions": "Get directions",

  // Staff roles. Presets rename them: a shop's staff are cashiers.
  "core.role.owner": "Owner",
  "core.role.manager": "Manager",
  "core.role.staff": "Staff",
  "core.role.driver": "Driver",

  // Sign-in
  "core.signIn.title": "Staff sign-in",
  "core.signIn.google": "Sign in with Google",
  "core.signIn.code": "Access code",
  "core.signIn.codeHint": "The code the owner gave you.",
  "core.signIn.pin": "Your PIN",
  "core.signIn.submit": "Sign in",
  "core.signIn.dev": "Sign in for development",
  "core.signIn.or": "or",
  "core.signIn.wrong": "That didn't work. Check it and try again.",
  "core.signIn.wrongPin": "Wrong PIN.",
  "core.signIn.notStaff": "{email} isn't on the team. Ask the owner to add you.",
  "core.signIn.tooMany": "Too many tries. Wait a few minutes and try again.",
  "core.signIn.paused": "Sign-in with a code is paused for today after too many wrong tries. Use another way in, or try tomorrow.",
  "core.signIn.expired": "That sign-in took too long. Start again.",
  "core.signIn.failed": "Google sign-in didn't finish. Try again.",
  "core.signIn.notSetUp": "Sign-in isn't set up yet. The site's secrets are missing: see the Tueely docs on staff sign-in.",
  "core.signIn.signedOut": "You're signed out.",
  "core.signIn.trust": "Trust this device for 400 days",
  "core.signOut": "Sign out",

  // Admin frame and home
  "core.admin.title": "Admin",
  "core.admin.home": "Home",
  "core.admin.welcome": "Hello, {name}",
  "core.admin.viewSite": "View site",
  "core.admin.menu": "Menu",
  "core.admin.noAccess": "You don't have access to this page. Ask the owner if you need it.",
  "core.admin.saved": "Saved.",
  "core.admin.save": "Save",
  "core.admin.cancel": "Cancel",
  "core.admin.delete": "Delete",
  "core.admin.remove": "Remove",
  "core.admin.add": "Add",
  "core.admin.edit": "Edit",
  "core.admin.back": "Back",
  "core.admin.none": "Nothing yet.",
  "core.admin.optional": "optional",
  "core.admin.confirm": "Are you sure?",
  "core.admin.changedElsewhere": "Someone else changed this at the same time. Look again and retry.",
  "core.admin.error": "Something went wrong. Nothing was changed.",
  "core.admin.checkMarked": "Check the ones marked below. Nothing was changed.",
  "core.admin.hours": "Opening hours",
  "core.admin.hoursAbout": "The weekly hours, holidays and one-off changes.",
  "core.admin.settings": "Settings",
  "core.admin.settingsAbout": "How the site and its features work.",
  "core.admin.team": "Team",
  "core.admin.teamAbout": "Who can sign in, and what each role can do.",
  "core.admin.activity": "Activity",
  "core.admin.activityAbout": "Who changed what, and when.",

  // Permissions
  "core.permission.team": "Add and remove team members",
  "core.permission.hours": "Change opening hours",
  "core.permission.settings": "Change settings",
  "core.permission.activity": "See the activity log",

  // Team page
  "core.team.members": "Team members",
  "core.team.owners": "Owners from the site's secrets can't be changed here.",
  "core.team.name": "Name",
  "core.team.email": "Google email",
  "core.team.emailHint": "They sign in with this Google account.",
  "core.team.role": "Role",
  "core.team.pin": "PIN",
  "core.team.pinHint": "4 to 8 digits. Not 1234, 0000 or one someone else has.",
  "core.team.newPin": "New PIN",
  "core.team.resetPin": "Set a new PIN",
  "core.team.add": "Add someone",
  "core.team.active": "Active",
  "core.team.paused": "Paused",
  "core.team.pause": "Pause",
  "core.team.resume": "Let back in",
  "core.team.lastSeen": "Last signed in",
  "core.team.never": "Never",
  "core.team.permissions": "What each role can do",
  "core.team.permissionsHint": "The owner can do everything. Changes apply at once, also to people signed in now.",
  "core.team.resetPermissions": "Back to the defaults",
  "core.team.weakPin": "Pick a less obvious PIN.",
  "core.team.pinTaken": "Someone else has that PIN. Pick another.",
  "core.team.emailTaken": "That email is already on the team.",
  "core.team.needEmailOrPin": "Give them a Google email or a PIN, so they can sign in.",
  "core.team.cantManage": "You can only manage roles below your own.",
  "core.team.self": "You can't change your own role or remove yourself.",

  // Hours page
  "core.hours.week": "Every week",
  "core.hours.weekHint": 'Write each day like "11:30-14:30, 17:00-22:00", or "closed". After midnight is fine: "17:00-01:00".',
  "core.hours.fromConfig": "Back to the hours the site was set up with",
  "core.hours.special": "Holidays and changes",
  "core.hours.specialHint": "A date here replaces that day's usual hours. Past dates are removed.",
  "core.hours.date": "Date",
  "core.hours.dayHours": "Hours",
  "core.hours.note": "Note",
  "core.hours.notePlaceholder": "Christmas Day",

  // Settings page
  "core.setting.website": "Website",
  "core.setting.announcement": "Announcement",
  "core.setting.announcementHint": "A short notice across the top of every page. Leave it empty to show nothing.",
  "core.setting.invalid": "That isn't a value this setting takes.",
  "core.setting.number": "Enter a whole number.",
  "core.setting.money": "Enter an amount, like 4.50.",
  "core.setting.numbers": "Enter whole numbers separated by commas, like 10, 15, 20.",
  "core.setting.tooLow": "The lowest it can be is {min}.",
  "core.setting.tooHigh": "The highest it can be is {max}.",
  "core.setting.tooLong": "Keep it to {max} characters.",
  "core.setting.tooMany": "At most {max} of them.",
  "core.unit.minutes": "minutes",
  "core.unit.days": "days",
  "core.unit.km": "km",

  "core.team.owner": "Owner, from the site's secrets",
  "core.team.ownerPin": "Owner, with the PIN from the site's secrets",
  "core.team.ownerHint": "To change owners, change ADMIN_EMAILS or OWNER_PIN with wrangler secret put.",
  "core.team.invalid": "Check the name, email and PIN, and try again.",
  "core.team.notFound": "That person isn't on the team any more.",
  "core.team.removeConfirm": "Remove {name} from the team? They're signed out at once.",
  "core.team.signInWith": "Signs in with",
  "core.team.save": "Save changes",

  // Activity log entries
  "core.activity.added": "Added {name} as {role}",
  "core.activity.changed": "Changed {name} ({role})",
  "core.activity.pin": "Set a new PIN for {name}",
  "core.activity.paused": "Paused {name}",
  "core.activity.resumed": "Let {name} back in",
  "core.activity.removed": "Removed {name} from the team",
  "core.activity.permissions": "Changed what each role can do",
  "core.activity.hours": "Changed the weekly opening hours",
  "core.activity.hoursReset": "Put the opening hours back to the site's own",
  "core.activity.special": "Set the hours for {date}: {hours}",
  "core.activity.specialRemoved": "Removed the special hours for {date}",
  "core.activity.settings": "Changed settings: {names}",

  // Activity page
  "core.activity.when": "When",
  "core.activity.who": "Who",
  "core.activity.what": "What",
  "core.activity.older": "Older",
};

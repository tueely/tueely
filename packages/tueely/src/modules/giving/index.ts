// Module shape.
import { defineModule, type DashboardContext } from "../../core/index.js";

const page = (file: string) => `dist/modules/giving/routes/${file}.js`;

/**
 * A page that asks for support: amounts and what each one does, links to the
 * business's own payment pages, bank details to copy, what it's being raised
 * for, and ways to help that aren't money. For a charity, a school or a
 * club, and for any business with a cause. Money never passes through the
 * site.
 */
export function giving() {
  return defineModule({
    name: "giving",
    title: "giving.title",
    about: "giving.about",
    icon: "heart",
    package: "tueely",
    permissions: { "giving.edit": { label: "giving.permission.edit", roles: ["manager"] } },
    routes: [
      { id: "giving.index", path: "support-us", file: page("support") },
      { id: "giving.admin", path: "admin/support", file: page("admin-support"), area: "admin" },
    ],
    nav: [{ route: "giving.index", label: "giving.title", place: "footer" }],
    action: { route: "giving.index", label: "giving.title", isReady: hasSomething },
    adminNav: [{ route: "giving.admin", label: "giving.title", description: "giving.admin.about", also: "giving.admin.also", permission: "giving.edit", group: "website", icon: "heart" }],
    setup: [
      {
        label: "giving.setup",
        route: "giving.admin",
        permission: "giving.edit",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM giving_page WHERE ways != '[]'").first()) !== null,
      },
    ],
    editors: { "giving.index": { route: "giving.admin", permission: "giving.edit" } },
    migrations: "migrations/giving",
    content: [{ table: "giving_page", title: "giving.title" }],
    vocabulary: GIVING_VOCABULARY,
  });
}

/** Whether the owner has said how to help yet. Until then the page only thanks people for looking, so there's no button to it. */
const hasSomething = async ({ db }: DashboardContext) =>
  (await db.prepare("SELECT 1 AS found FROM giving_page WHERE ways LIKE '%\"on\":true%' OR goals LIKE '%\"on\":true%' OR helps != '[]' OR body != ''").first()) !== null;

export const GIVING_VOCABULARY = {
  "giving.title": "Support us",
  "giving.about": "Ask for donations: amounts with what each one does, links to your own payment page, bank details to copy, goals, and other ways to help.",
  "giving.intro": "Thank you for thinking of {site}. Here's how you can help.",
  "giving.empty": "There's nothing to give to right now, but thank you for looking.",
  "giving.choose": "Choose an amount",
  "giving.other": "Another amount",
  "giving.otherText": "Whatever suits you. Every bit of it helps.",
  "giving.giveWith": "Give with {way}",
  "giving.giveAmountWith": "Give {amount} with {way}",
  "giving.typed": "With {way}, you type {amount} on the next page.",
  "giving.away": "It opens a secure payment page. We never see your card.",
  "giving.copy": "Copy",
  "giving.bodyTitle": "Where it goes",
  "giving.goalsTitle": "What we're raising money for",
  "giving.waysTitle": "Other ways to give",
  "giving.onlyWaysTitle": "Ways to give",
  "giving.helpsTitle": "Help without money",
  "giving.goal.raised": "{amount} raised",
  "giving.goal.of": "of {amount}",
  "giving.goal.reached": "We did it. Thank you!",
  "giving.goal.until": "Until {date}",
  "giving.setup": "Say how people can support you",

  "giving.permission.edit": "Change how people can give, and the goals",

  "giving.admin.about": "How people can give or help, what it's for, and how far along you are.",

  "giving.admin.also": "donate, donations, donors, give, giving, support, sponsor, fundraising, goals, PayPal, e-Transfer, cheque, bank",
  "giving.admin.see": "See it on the site",
  "giving.admin.words": "The words",
  "giving.admin.intro": "Under the title",
  "giving.admin.body": "Where the money goes",
  "giving.admin.bodyHint": "People give more easily when they know what it pays for.",
  "giving.admin.photo": "Photo",
  "giving.admin.amounts": "Amounts",
  "giving.admin.amountsAbout": "Buttons to choose from, each with what it does. Two to four work best. They show when there's a payment page to send them to.",
  "giving.admin.amount": "Amount",
  "giving.admin.amountText": "What it does, such as “Dinner for two people”",
  "giving.admin.addAmount": "Add an amount",
  "giving.admin.ways": "Ways to give",
  "giving.admin.waysAbout": "The first payment page is the main button.",
  "giving.admin.addWay": "Add a way to give",
  "giving.admin.wayTitle": "Name",
  "giving.admin.wayText": "How to do it",
  "giving.admin.url": "The payment page's address",
  "giving.admin.urlHint": "From PayPal, Stripe, or wherever you take payments. A PayPal.Me or Stripe link gets the amount by itself. For another page that takes one in its address, put {amount} where it goes.",
  "giving.admin.urlFix": "Give the whole address, starting with https://.",
  "giving.admin.button": "The button's words",
  "giving.admin.buttonHint": "Put {amount} where the amount goes. Leave it empty for “{example}”.",
  "giving.admin.details": "To copy",
  "giving.admin.detailLabel": "What it is",
  "giving.admin.detailValue": "What to copy",
  "giving.admin.addDetail": "Add a line",
  "giving.admin.goals": "Goals",
  "giving.admin.goalsAbout": "Something you're raising money for. Change the amount as it comes in, and the bar on the site follows.",
  "giving.admin.goalSoFar": "{raised} of {target}",
  "giving.admin.addGoal": "Add a goal",
  "giving.admin.goalTitle": "What it's for",
  "giving.admin.goalText": "Why it matters",
  "giving.admin.raised": "Raised so far",
  "giving.admin.target": "Out of",
  "giving.admin.targetHint": "Leave it empty to show only what's come in.",
  "giving.admin.endsOn": "Last day",
  "giving.admin.endsOnHint": "It leaves the site the day after. Leave it empty to keep it.",
  "giving.admin.helps": "Help without money",
  "giving.admin.helpsAbout": "Volunteering, sharing a flyer, things people can bring.",
  "giving.admin.helpTitle": "What they can do",
  "giving.admin.helpText": "A few words about it",
  "giving.admin.helpHref": "Where it goes, such as {example}",
  "giving.admin.addHelp": "Add one",
  "giving.admin.note": "Small print",
  "giving.admin.noteHint": "Such as your charity number, and when receipts are sent.",

  "giving.way.link": "A payment page",
  "giving.way.linkAbout": "PayPal, a Stripe link, a fundraising site.",
  "giving.way.transfer": "Bank transfer",
  "giving.way.transferAbout": "Or an e-transfer, with details to copy.",
  "giving.way.cheque": "Cheque",
  "giving.way.chequeAbout": "Who to make it out to, and where it goes.",
  "giving.way.cash": "Cash",
  "giving.way.cashAbout": "Where and when to bring it.",
  "giving.way.other": "Something else",
  "giving.way.otherAbout": "A gift in a will, stamps, old laptops.",
  "giving.way.transfer.to": "Send it to",
  "giving.way.transfer.message": "Write in the message",
  "giving.way.cheque.to": "Make it out to",
  "giving.way.cheque.post": "Post it to",

  "giving.activity.saved": "Changed how people can support you",
};

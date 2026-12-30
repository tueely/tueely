// Module shape.
import { defineModule, type SettingDefinition } from "../../core/index.js";

const page = (file: string) => `dist/modules/loyalty/routes/${file}.js`;

const SETTINGS: Record<string, SettingDefinition> = {
  "loyalty.stamps": { default: 10, label: "loyalty.setting.stamps", hint: "loyalty.setting.stampsHint", section: "loyalty.title", input: { kind: "number", min: 2, max: 20 } },
  "loyalty.reward": { default: "", label: "loyalty.setting.reward", hint: "loyalty.setting.rewardHint", section: "loyalty.title", input: { kind: "text", maxLength: 60 } },
  "loyalty.rule": { default: "", label: "loyalty.setting.rule", hint: "loyalty.setting.ruleHint", section: "loyalty.title", input: { kind: "text", maxLength: 160 } },
  "loyalty.terms": { default: "", label: "loyalty.setting.terms", hint: "loyalty.setting.termsHint", section: "loyalty.title", input: { kind: "text", maxLength: 400, multiline: true } },
};

/**
 * A stamp card on the customer's phone. They make one with their name and
 * number, show its six letters at the counter, and staff stamp it. A full
 * card is a reward, waiting until they use it. No app and no password.
 */
export function loyalty() {
  return defineModule({
    name: "loyalty",
    title: "loyalty.title",
    about: "loyalty.about",
    icon: "gift",
    package: "tueely",
    settings: SETTINGS,
    permissions: {
      "loyalty.stamp": { label: "loyalty.permission.stamp", roles: ["manager", "staff"] },
      "loyalty.manage": { label: "loyalty.permission.manage", roles: ["manager"] },
    },
    routes: [
      { id: "loyalty.join", path: "rewards", file: page("join-page") },
      { id: "loyalty.card", path: "rewards/card/:token", file: page("card-page"), private: true },
      { id: "loyalty.admin", path: "admin/rewards", file: page("admin-cards"), area: "admin" },
    ],
    nav: [{ route: "loyalty.join", label: "loyalty.title", place: "footer" }],
    adminNav: [{ route: "loyalty.admin", label: "loyalty.title", description: "loyalty.admin.about", also: "loyalty.admin.also", permission: "loyalty.stamp", group: "people", icon: "gift" }],
    dashboard: [{ permission: "loyalty.stamp", load: async (context) => (await import("./dashboard.js")).loyaltyDashboard(context) }],
    setup: [
      {
        label: "loyalty.setup",
        route: "core.settings",
        permission: "core.settings",
        done: async ({ db, site }) => (await (await import("./server.js")).loyaltyPlan(db, site)).isChosen,
      },
    ],
    editors: { "loyalty.join": { route: "core.settings", permission: "core.settings" } },
    migrations: "migrations/loyalty",
    stays: ["loyalty_cards", "loyalty_events"],
    vocabulary: LOYALTY_VOCABULARY,
  });
}

export const LOYALTY_VOCABULARY = {
  "loyalty.title": "Rewards",
  "loyalty.about": "A stamp card on people's phones. No app: they show a code, you add a stamp.",
  "loyalty.anyReward": "Something on us",
  "loyalty.anyRule": "One stamp each time you visit.",
  "loyalty.heading": "Come back for something free",
  "loyalty.intro": "{count} stamps on your card, and it's yours: {reward}.",
  "loyalty.getCard": "Get your card",
  "loyalty.cardFor": "{name}'s card",
  "loyalty.yourCard": "Your card",
  "loyalty.code": "Card code",
  "loyalty.progress": "{count} of {total} stamps",
  "loyalty.next": "The last one gets you:",

  "loyalty.how.title": "How it works",
  "loyalty.how.make": "Make a card",
  "loyalty.how.makeText": "Your name and number. No app and no password.",
  "loyalty.how.show": "Show it when you pay",
  "loyalty.how.use": "Fill it up",
  "loyalty.how.useText": "A full card is {reward}. Use it that day or save it.",

  "loyalty.join.title": "Make a card",
  "loyalty.join.name": "Your first name",
  "loyalty.field.name": "First name",
  "loyalty.join.phone": "Mobile number",
  "loyalty.join.phoneHint": "So we can find your card if you lose it. We won't call or text.",
  "loyalty.join.send": "Make my card",
  "loyalty.join.sending": "Making it…",
  "loyalty.open.title": "Already have one?",
  "loyalty.open.text": "Open it on this phone with your number and the code on your card. Lost the code? Ask us at the counter.",
  "loyalty.open.code": "Card code",
  "loyalty.open.send": "Open my card",

  "loyalty.card.left": "{count} more to go",
  "loyalty.card.leftOne": "One more to go",
  "loyalty.card.ready": "You've got {reward} waiting",
  "loyalty.card.readyMany": "You've got {count} rewards waiting",
  "loyalty.card.use": "Tell us at the counter when you'd like it.",
  "loyalty.card.show": "Show this code when you pay",
  "loyalty.card.keep": "This card stays on this phone. Keep a bookmark, or write the code down.",
  "loyalty.card.history": "Your visits",
  "loyalty.card.none": "No stamps yet. The first one's waiting at the counter.",
  "loyalty.card.stamped": "1 stamp",
  "loyalty.card.stampedMany": "{count} stamps",
  "loyalty.card.used": "Used a reward",
  "loyalty.card.missing": "We can't find that card. Make a new one, or ask us at the counter.",
  "loyalty.card.other": "Not your card?",
  "loyalty.card.otherAction": "Make or open another",

  "loyalty.permission.stamp": "Stamp cards and give rewards",
  "loyalty.permission.manage": "Delete reward cards",
  "loyalty.setting.stamps": "Stamps to fill a card",
  "loyalty.setting.stampsHint": "Eight to ten is usual.",
  "loyalty.setting.reward": "What a full card gets them",
  "loyalty.setting.rewardHint": "As it reads in the middle of a sentence: a free coffee.",
  "loyalty.setting.rule": "What earns a stamp",
  "loyalty.setting.ruleHint": "In a sentence. Empty for: One stamp each time you visit.",
  "loyalty.setting.terms": "Small print",
  "loyalty.setting.termsHint": "Shown under the form. Empty for none.",
  "loyalty.setup": "Choose what a full reward card gets",

  "loyalty.admin.about": "Find someone's card, stamp it, and give them their reward.",

  "loyalty.admin.also": "loyalty, stamps, cards, points, rewards",
  "loyalty.admin.search": "Card code, phone or name",
  "loyalty.admin.find": "Find",
  "loyalty.admin.recent": "Used lately",
  "loyalty.admin.results": "Found",
  "loyalty.admin.none": "No cards yet. People make one on your website, or you can make one for them here.",
  "loyalty.admin.noneFound": "No card with that code, phone or name.",
  "loyalty.admin.stamp": "Add a stamp",
  "loyalty.admin.stampTwo": "Add 2",
  "loyalty.admin.give": "Give the reward",
  "loyalty.admin.ready": "Reward ready",
  "loyalty.admin.readyMany": "{count} rewards ready",
  "loyalty.admin.undo": "Undo the last one",
  "loyalty.admin.close": "Close",
  "loyalty.admin.history": "Lately",
  "loyalty.admin.since": "Since {when}",
  "loyalty.admin.ever": "{count} stamps ever",
  "loyalty.admin.by": "by {name}",
  "loyalty.admin.event.stamp": "1 stamp",
  "loyalty.admin.event.stamps": "{count} stamps",
  "loyalty.admin.event.reward": "Reward given",
  "loyalty.admin.add": "Make a card for someone",
  "loyalty.admin.addHint": "Then tell them to open {address} and type their number and the code.",
  "loyalty.admin.addIt": "Make the card",
  "loyalty.admin.delete": "Delete card",
  "loyalty.admin.deleteConfirm": "Delete {name}'s card and everything on it? This can't be undone.",
  "loyalty.admin.stamped": "Stamps this week",
  "loyalty.admin.cards": "{count} cards in use",

  "loyalty.problem.name": "Tell us your name.",
  "loyalty.problem.phone": "That phone number doesn't look right.",
  "loyalty.problem.taken": "There's already a card for that number. Open it with its code, or ask us at the counter.",
  "loyalty.problem.code": "That number and code don't go together. Check them, or ask us at the counter.",
  "loyalty.problem.tooMany": "That's a lot of tries at once. Try again later.",
  "loyalty.problem.noReward": "There's no reward waiting on this card any more.",
  "loyalty.problem.nothing": "There's nothing to undo.",
  "loyalty.activity.reward": "Gave {name} a reward",
  "loyalty.activity.undo": "Undid the last stamp or reward on {name}'s card",
  "loyalty.activity.deleted": "Deleted {name}'s reward card",
} as const;

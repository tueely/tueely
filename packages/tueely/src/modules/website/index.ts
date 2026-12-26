// Module shape.
import { defineModule } from "../../core/index.js";

const page = (file: string) => `dist/modules/website/routes/${file}.js`;

/**
 * The website around everything else: the home page, the page about
 * visiting, questions and answers, and any page the owner writes, such as
 * about us or privacy. The home page shows a part of every other feature
 * that's on, so it suits a site with one of them or all.
 *
 * A site with its own home page lists it before the package's in
 * app/routes.ts, and that one shows instead.
 */
export function website() {
  return defineModule({
    name: "website",
    title: "website.title",
    about: "website.about",
    icon: "home",
    package: "tueely",
    enhances: ["catalog", "ordering", "bookings", "enquiries", "gallery", "events", "reviews", "blog", "services", "loyalty", "newsletter"],
    settings: {
      "website.home": {
        default: {},
        description: "The home page: its first words and photo, the story, and which sections show in what order. See HomeSettings in modules/website/home.ts.",
      },
      "website.menu": {
        default: [],
        description: "The links at the top and foot of every page, in the owner's order: [{ href, place }]. See modules/website/menu.ts.",
      },
    },
    vocabulary: WEBSITE_VOCABULARY,
    permissions: {
      "website.edit": { label: "website.permission.edit", roles: ["manager", "editor"] },
    },
    routes: [
      { id: "website.home", path: "", file: page("home") },
      { id: "website.visit", path: "visit", file: page("visit") },
      { id: "website.faq", path: "faq", file: page("faq") },
      { id: "website.page", path: ":page", file: page("page") },
      { id: "website.adminHome", path: "admin/website", file: page("admin-home"), area: "admin" },
      { id: "website.adminPages", path: "admin/website/pages", file: page("admin-pages"), area: "admin" },
      { id: "website.adminPage", path: "admin/website/pages/:id", file: page("admin-page"), area: "admin" },
      { id: "website.adminMenu", path: "admin/website/menu", file: page("admin-menu"), area: "admin" },
      { id: "website.adminFaqs", path: "admin/website/questions", file: page("admin-faqs"), area: "admin" },
      { id: "website.adminPeople", path: "admin/website/people", file: page("admin-people"), area: "admin" },
    ],
    nav: [
      { route: "website.visit", label: "website.visit.title" },
      { route: "website.faq", label: "website.faq.title", place: "footer" },
    ],
    adminNav: [{ route: "website.adminHome", label: "website.admin.title", description: "website.admin.about", permission: "website.edit", group: "website", icon: "page" }],
    setup: [
      {
        label: "website.setup.home",
        route: "website.adminHome",
        permission: "website.edit",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM core_settings WHERE key = 'website.home'").first()) !== null,
      },
      {
        label: "website.setup.pages",
        route: "website.adminPages",
        permission: "website.edit",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM website_pages WHERE is_published = 1 LIMIT 1").first()) !== null,
      },
    ],
    migrations: "migrations/website",
    sitemapPaths: async (db, href) => {
      const { results } = await db.prepare("SELECT slug, title FROM website_pages WHERE is_published = 1 ORDER BY position").all<{ slug: string; title: string }>();
      return results.map((row) => ({ path: href("website.page", { page: row.slug }), title: row.title }));
    },
  });
}

export const WEBSITE_VOCABULARY = {
  "website.title": "Website",
  "website.about": "The home page, pages you write yourself, questions and answers, and the people behind the business.",
  "website.permission.edit": "Change the home page, pages, menu, people and questions",

  // The home page's headings. The owner can write their own over each.
  "website.home.featured": "What's good right now",
  "website.home.services": "What we do",
  "website.home.story": "Our story",
  "website.home.events": "Coming up",
  "website.home.reviews": "What people say",
  "website.home.gallery": "Have a look around",
  "website.home.blog": "From the journal",
  "website.home.loyalty": "Regulars get rewarded",
  "website.home.faq": "Good to know",
  "website.home.visit": "Come by",
  "website.home.today": "Right now",
  "website.home.allPhotos": "See all the photos",
  "website.home.allFaqs": "All questions",
  "website.home.moreAbout": "More about visiting",
  "website.today.pickup": "Pickup in about {minutes} minutes",
  "website.today.order": "Order now",
  "website.today.event": "Today, {time}",
  "website.today.orderAhead": "Order ahead",
  "website.today.orderAheadDetail": "Pick a time for when we're open",

  "website.visit.title": "Visit",
  "website.visit.intro": "Where we are, when we're open, and how to reach us.",
  "website.faq.title": "Questions",
  "website.faq.intro": "The things people ask us most.",
  "website.faq.empty": "No questions here yet.",
  "website.faq.more": "Didn't find your answer?",
  "website.people.title": "The people",

  "website.admin.title": "Pages",
  "website.admin.about": "The home page, pages you write yourself, the menu, people and questions.",
  "website.admin.home": "Home page",
  "website.admin.homeAbout": "The first words and photo, and what shows below them.",
  "website.admin.pages": "Pages",
  "website.admin.pagesAbout": "About us, privacy, and anything else you want to say.",
  "website.admin.menu": "Menu",
  "website.admin.menuAbout": "Which pages are linked at the top, and in what order.",
  "website.admin.people": "People",
  "website.admin.peopleAbout": "Who's behind the business. Any page can show them under its text.",
  "website.admin.faqs": "Questions",
  "website.admin.faqsAbout": "What people ask, and the answers.",
  "website.admin.see": "See it on the site",
  "website.setup.home": "Write the first words on your home page",
  "website.setup.pages": "Write a page about the business",

  // The home page's admin
  "website.hero.title": "The top of the page",
  "website.hero.layout": "Layout",
  "website.hero.layout.photo": "Wide photo",
  "website.hero.layout.split": "Tall photo beside",
  "website.hero.layout.sign": "Words only",
  "website.hero.sign": "Sign",
  "website.hero.signHint": "Painted across the page. Leave it empty for the business's name. A few words at most.",
  "website.hero.text": "Under the sign",
  "website.hero.textHint": "What you are, in a sentence. Leave it empty for the business's description.",
  "website.hero.photo": "Photo",
  "website.story.heading": "The story",
  "website.story.title": "Said big",
  "website.story.titleHint": "One or two sentences that could only be about you.",
  "website.story.text": "A little more",
  "website.story.first": "First photo",
  "website.story.second": "Second photo",
  "website.story.linkLabel": "Link's words",
  "website.story.linkHref": "Link's address",
  "website.sections.heading": "Sections",
  "website.sections.hint": "What shows below, in this order. A section with nothing in it leaves itself out.",
  "website.sections.title": "Heading over {name}",
  "website.sections.show": "Show {name}",
  "website.sections.today": "Open now, pickup time and directions",
  "website.preview.title": "How it looks now",
  "website.preview.hint": "Changes show here once they're saved.",

  // Pages
  "website.page.add": "Write a page",
  "website.page.edit": "Edit page",
  "website.page.title": "Title",
  "website.page.intro": "Under the title",
  "website.page.introHint": "One or two sentences. Search engines show them too.",
  "website.page.body": "Text",
  "website.page.slug": "Address",
  "website.page.slugHint": "The end of its address. Made from the title when left empty.",
  "website.page.photo": "Photo at the top",
  "website.page.place": "Linked from",
  "website.page.place.header": "The menu at the top",
  "website.page.place.footer": "The foot of every page",
  "website.page.place.none": "Nowhere: only people with the address find it",
  "website.page.showsPeople": "Show the people under the text",
  "website.page.published": "On the site",
  "website.page.draft": "Not on the site",
  "website.page.publish": "Show it on the site",
  "website.page.none": "No pages yet. Most sites have one about the business and one on privacy.",
  "website.page.updated": "Changed {when}",
  "website.page.at": "At {address}",
  "website.page.settings": "Where it shows",
  "website.page.deleteConfirm": "Delete the page \"{title}\"? This can't be undone.",
  "website.page.problem.title": "Give the page a title.",
  "website.page.problem.slug": "Write an address with letters or numbers in it.",
  "website.page.problem.slugTaken": "Another page has that address. Choose a different one.",
  "website.page.problem.notFound": "That page isn't there any more.",

  // Menu
  "website.menu.intro": "The first few at the top show in the menu. The rest go under \"More\", and on a phone they're all in one list.",
  "website.menu.link": "Page",
  "website.menu.place": "Where",
  "website.menu.place.header": "At the top",
  "website.menu.place.footer": "Only at the foot",
  "website.menu.place.hidden": "Nowhere",

  // Questions
  "website.faq.add": "Add a question",
  "website.faq.question": "Question",
  "website.faq.answer": "Answer",
  "website.faq.topic": "Topic",
  "website.faq.topicHint": "Questions with the same topic are grouped together. Optional.",
  "website.faq.visible": "On the site",
  "website.faq.featured": "Also on the home page",
  "website.faq.none": "No questions yet. Start with the ones you answer on the phone every week.",
  "website.faq.invalid": "Write both the question and the answer.",
  "website.faq.deleteConfirm": "Delete this question?",

  // People
  "website.person.add": "Add someone",
  "website.person.name": "Name",
  "website.person.role": "What they do",
  "website.person.bio": "A sentence about them",
  "website.person.photo": "Photo",
  "website.person.visible": "On the site",
  "website.person.none": "Nobody yet. People like to know who they're dealing with.",
  "website.person.invalid": "Give at least a name.",
  "website.person.deleteConfirm": "Take {name} off?",

  "website.activity.home": "Changed the home page",
  "website.activity.page": "Saved the page {title}",
  "website.activity.pageDeleted": "Deleted the page {title}",
  "website.activity.menu": "Changed the menu",
  "website.activity.faqs": "Changed the questions",
  "website.activity.people": "Changed the people",
};

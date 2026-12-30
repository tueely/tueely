// For places people come to learn or take part: a language school, a
// tutoring centre, a weekend school, a pottery studio, a community centre, a
// charity that runs classes. Its programs come first, with who each one is
// for, when it's on and what it costs.
import { definePreset, type PresetDefinition } from "../core/index.js";
import { SIDE_SHOP } from "./side-shop.js";

export function school(): PresetDefinition {
  return definePreset({
    name: "school",
    businessType: "EducationalOrganization",
    icons: { services: "class" },
    names: {
      ...SIDE_SHOP.names,
      "services.service": ["program", "programs"],
      "bookings.booking": ["visit", "visits"],
    },
    vocabulary: {
      ...SIDE_SHOP.vocabulary,
      "catalog.intro": "Books and bits we use ourselves.",
      "catalog.action": "See our [catalog.items]",
      "catalog.seeAll": "See all our [catalog.items]",
      "catalog.setup": "Add your [catalog.items], with photos",
      "services.action": "See our [services.services]",
      "services.about": "Your classes, courses and camps: who each is for, when it's on, what it costs, and a button to register.",
      "services.intro": "Who each one is for, when it's on and what it costs.",
      "services.more": "Other [services.services]",
      "services.book": "Come and try it",
      "services.join": "Register",
      "services.notFound": "We don't run that any more.",
      "services.seeAll": "See all our [services.services]",
      "services.price.session": "{price} a lesson",
      "services.unit.session": "A lesson",
      "services.setup": "List your [services.services], with their days and prices",
      "services.admin.about": "What people can join: who it's for, when it's on and what it costs.",
      "services.admin.none": "Nothing here yet. Add the first [services.service].",
      "services.admin.timesAbout": "The days it's on, with a line for each time. Leave it empty if you agree on a time with each person.",
      "forms.starter.joining.title": "Register",

      "bookings.title": "Book a visit",
      "bookings.about": "People ask for a day and a time to come and look around, or to try a class. You confirm, and every visit is in one diary.",
      "bookings.action": "Book a visit",
      "bookings.intro": "Come and look around, sit in on a class or try one. Tell us when suits you, and we'll get back to you to confirm.",
      "bookings.service": "What would you like to see?",
      "bookings.serviceAny": "I'd just like to look around",
      "bookings.notesHint": "Who's coming, how old they are, what they'd like to try.",

      "events.intro": "What's coming up, and how to be there.",
      "blog.title": "News",
      "blog.intro": "What's new, what's been going on, and things we've learned.",
      "channels.title": "From our classes",
      "channels.about": "Recordings, notes, files and live classes from your channels on Telegram and YouTube, on your own site by themselves.",
      "channels.intro": "Recordings, notes and files from our classes, as they're posted. Missed one? It's here.",
      "channels.back": "All our classes",
      "channels.numbered": "Lesson {number}",
      "channels.live.title": "Live classes",
      "channels.live.intro": "This week's classes, and where to join them.",
      "channels.live.none": "No live classes are planned right now.",
      "channels.live.since": "There hasn't been a class since {date}. When they start again, you'll see it here.",
      "channels.live.recorded": "Earlier lessons:",
      "channels.quotes.title": "Reminders",
      "channels.quotes.intro": "One for every day, to keep or to send to someone.",
      "channels.quotes.back": "All reminders",
      "channels.quotes.more": "More reminders",
      "newsletter.intro": "New [services.services], dates to keep and what's been going on. Once or twice a month, and never anyone else's adverts.",

      "website.home.featured": "Some of our [catalog.items]",
      "website.home.services": "What you can join",
      "website.home.blog": "What's new",
      "website.section.quotes": "Reminder of the day",
      "website.section.servicesAbout": "What people can join, with photos, days and prices.",

      "core.signIn.about": "[services.services], forms and everything on the site.",
      "core.group.sell": "What you offer",
      "core.group.people": "People",
    },
    paths: {
      ...SIDE_SHOP.paths,
      "services.index": "programs",
      "services.item": "programs/:service",
      "blog.index": "news",
      "blog.feed": "news/feed.xml",
      "blog.topic": "news/topic/:topic",
      "blog.archive": "news/archive/:month",
      "blog.post": "news/:post",
      "channels.quotes": "reminders",
      "channels.quote": "reminders/:post",
      "channels.index": "classes",
      "channels.page": "classes/:page",
      "channels.post": "classes/:page/:post",
      "channels.feed": "classes/:page/feed.xml",
      "channels.played": "classes/:page/:post/played",
    },
    settings: {
      "services.layout": "cards",
      // A visit is one person or one family.
      "bookings.askParty": false,
      "catalog.showSoldOut": true,
      // A school's own books, mostly, and a cover isn't one with its title cut off.
      "catalog.layout": "covers",
      // Years of news, and teachers who already have a CV.
      "blog.showArchive": true,
      "jobs.askCv": true,
    },
  });
}

// Module shape.
import { defineModule, editorId, type SettingDefinition } from "../../core/index.js";
import type { Database } from "../../server/index.js";

const page = (file: string) => `dist/modules/blog/routes/${file}.js`;
const section = "blog.title";

const SETTINGS: Record<string, SettingDefinition> = {
  "blog.layout": {
    default: "lead",
    description: "How posts are listed: the newest one big and the rest in rows, all as cards, or only their titles under each month.",
    label: "blog.setting.layout",
    section,
    input: {
      kind: "choice",
      choices: [
        { value: "lead", label: "blog.setting.layout.lead" },
        { value: "cards", label: "blog.setting.layout.cards" },
        { value: "titles", label: "blog.setting.layout.titles" },
      ],
    },
  },
  "blog.perPage": { default: 9, label: "blog.setting.perPage", section, input: { kind: "number", min: 3, max: 48 } },
  "blog.showAuthor": { default: true, label: "blog.setting.showAuthor", section },
  "blog.showArchive": { default: false, label: "blog.setting.showArchive", hint: "blog.setting.showArchiveHint", section },
};

/**
 * Posts: news, recipes, advice, whatever the business writes. Four levels
 * of access, given to roles on the team page:
 *
 *   blog.write    write posts and send them for review; change your own
 *                 until they're published;
 *   blog.edit     change anyone's posts, published ones too;
 *   blog.publish  publish, schedule, send back and take down;
 *   blog.manage   delete posts and set up topics.
 *
 * To start with, writers write, editors do everything but delete, and
 * managers do it all.
 */
export function blog() {
  return defineModule({
    name: "blog",
    title: "blog.title",
    about: "blog.about",
    icon: "write",
    package: "tueely",
    settings: SETTINGS,
    permissions: {
      "blog.write": { label: "blog.permission.write", roles: ["manager", "editor", "writer"] },
      "blog.edit": { label: "blog.permission.edit", roles: ["manager", "editor"] },
      "blog.publish": { label: "blog.permission.publish", roles: ["manager", "editor"] },
      "blog.manage": { label: "blog.permission.manage", roles: ["manager"] },
    },
    routes: [
      { id: "blog.index", path: "blog", file: page("blog-page") },
      { id: "blog.feed", path: "blog/feed.xml", file: page("feed"), area: "api", private: false },
      { id: "blog.topic", path: "blog/topic/:topic", file: page("topic-page") },
      { id: "blog.archive", path: "blog/archive/:month", file: page("archive-page") },
      { id: "blog.post", path: "blog/:post", file: page("post-page") },
      { id: "blog.admin", path: "admin/blog", file: page("admin-posts"), area: "admin" },
      { id: "blog.adminTopics", path: "admin/blog/topics", file: page("admin-topics"), area: "admin" },
      { id: "blog.adminPost", path: "admin/blog/:id", file: page("admin-post"), area: "admin" },
      { id: "blog.adminVersions", path: "admin/blog/:id/versions", file: page("admin-versions"), area: "admin" },
    ],
    nav: [{ route: "blog.index", label: "blog.title" }],
    adminNav: [
      {
        route: "blog.admin",
        label: "blog.admin.title",
        description: "blog.admin.about",
        also: "blog.admin.also",
        permission: "blog.write",
        group: "website",
        icon: "write",
        countLabel: "blog.admin.toReview",
        // Only those who can answer it.
        countPermission: "blog.publish",
        count: async (db: Database) => (await db.prepare("SELECT COUNT(*) AS count FROM blog_posts WHERE status = 'review'").first<{ count: number }>())?.count ?? 0,
      },
    ],
    setup: [
      {
        label: "blog.setup",
        route: "blog.admin",
        permission: "blog.write",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM blog_posts LIMIT 1").first()) !== null,
      },
    ],
    adminTabs: [{ route: "blog.adminTopics", label: "blog.admin.topics", description: "blog.admin.topicsAbout", also: "blog.admin.topicsAlso", permission: "blog.manage" }],
    editors: {
      "blog.index": { route: "blog.admin", permission: "blog.write" },
      "blog.topic": { route: "blog.adminTopics", permission: "blog.manage" },
      "blog.post": { route: "blog.adminPost", permission: "blog.write", find: editorId("blog_posts", "post") },
    },
    migrations: "migrations/blog",
    content: [
      { table: "blog_topics", title: "blog.content.topics", name: ["name"], unique: ["slug"], page: { route: "blog.topic", param: "topic" }, edit: { route: "blog.adminTopics", permission: "blog.manage" } },
      {
        table: "blog_posts",
        title: "blog.admin.title",
        name: ["title"],
        needs: { topic_id: "blog_topics" },
        unique: ["slug"],
        stays: ["staff_id"],
        counts: "version",
        page: { route: "blog.post", param: "post" },
        // A writer sees only their own posts and the published ones, so only an editor finds any by its title.
        edit: { route: "blog.adminPost", permission: "blog.edit" },
        before: `INSERT INTO blog_versions (id, post_id, version, title, excerpt, body, saved_by, saved_at)
          SELECT lower(hex(randomblob(12))), id, version, title, excerpt, body, updated_by, updated_at FROM blog_posts WHERE id IN (SELECT value FROM json_each(?1))`,
      },
      { table: "blog_post_topics", key: ["post_id", "topic_id"], partOf: { column: "post_id", table: "blog_posts" }, needs: { topic_id: "blog_topics" } },
    ],
    stays: ["blog_versions"],
    vocabulary: BLOG_VOCABULARY,
    sitemapPaths: async (db, href) => {
      const now = new Date().toISOString();
      const [posts, topics] = await Promise.all([
        db.prepare("SELECT slug, title FROM blog_posts WHERE status = 'published' AND published_at <= ? ORDER BY published_at DESC LIMIT 5000").bind(now).all<{ slug: string; title: string }>(),
        db
          .prepare(
            `SELECT slug, name FROM blog_topics t
             WHERE EXISTS (SELECT 1 FROM blog_posts p LEFT JOIN blog_post_topics x ON x.post_id = p.id WHERE (p.topic_id = t.id OR x.topic_id = t.id) AND p.status = 'published' AND p.published_at <= ?)
             ORDER BY position`,
          )
          .bind(now)
          .all<{ slug: string; name: string }>(),
      ]);
      return [
        ...topics.results.map((row) => ({ path: href("blog.topic", { topic: row.slug }), title: row.name })),
        ...posts.results.map((row) => ({ path: href("blog.post", { post: row.slug }), title: row.title })),
      ];
    },
  });
}

export const BLOG_VOCABULARY = {
  "blog.title": "Blog",
  "blog.about": "Write posts, with photos and drafts. Writers send theirs for review, and editors publish or schedule them.",
  "blog.intro": "News, notes and things we've learned.",
  "blog.empty": "Nothing here yet. Come back soon.",
  "blog.emptyTopic": "Nothing about this yet.",
  "blog.all": "Everything",
  "blog.topics": "Topics",
  "blog.by": "By {name}",
  "blog.reading": "{minutes} min read",
  "blog.updated": "Changed {date}",
  "blog.more": "Read next",
  "blog.back": "All posts",
  "blog.newer": "Newer",
  "blog.older": "Older",
  "blog.page": "Page {page} of {pages}",
  "blog.feed": "Follow by RSS",
  "blog.archive": "Look back",
  "blog.archive.posts": "{month}, {count} posts",
  "blog.archive.postsOne": "{month}, 1 post",
  "blog.notFound": "That post isn't here any more.",
  "blog.preview": "Only you can see this. It isn't published yet.",
  "blog.previewEdit": "Go on writing",
  "blog.seeAll": "Read them all",

  "blog.permission.write": "Write posts, and change their own until they're published",
  "blog.permission.edit": "Change anyone's posts",
  "blog.permission.publish": "Publish, schedule and take down posts",
  "blog.permission.manage": "Delete posts and set up topics",
  "blog.setting.layout": "How posts are listed",
  "blog.setting.layout.lead": "The newest one big, the rest in rows",
  "blog.setting.layout.cards": "As cards with their photos",
  "blog.setting.layout.titles": "Only titles, under each month",
  "blog.setting.perPage": "Posts on a page",
  "blog.setting.showAuthor": "Show who wrote each post",
  "blog.setting.showArchive": "Show the archive under the posts",
  "blog.setting.showArchiveHint": "Every month with posts in it, once there are more than three, and a page for each.",
  "blog.setup": "Write your first post",

  "blog.state.draft": "Draft",
  "blog.state.review": "In review",
  "blog.state.scheduled": "Scheduled",
  "blog.state.published": "Published",
  "blog.state.archived": "Archived",

  "blog.admin.title": "Posts",
  "blog.admin.about": "Write posts, see what's waiting for review, and choose when each goes up.",
  "blog.admin.also": "blog, posts, articles, news, journal, write, drafts, topics",
  "blog.admin.toReview": "Posts to review",
  "blog.admin.add": "Write a post",
  "blog.admin.view.all": "All",
  "blog.admin.view.mine": "Mine",
  "blog.admin.view.draft": "Drafts",
  "blog.admin.view.review": "To review",
  "blog.admin.view.scheduled": "Scheduled",
  "blog.admin.view.published": "Published",
  "blog.admin.view.archived": "Archived",
  "blog.admin.none": "Nothing here. The first post can be short: what's new, and one good photo.",
  "blog.admin.noneFound": "No posts with those words.",
  "blog.admin.search": "Search posts",
  "blog.admin.find": "Search",
  "blog.admin.topics": "Topics",
  "blog.admin.topicsAlso": "categories, tags, subjects",
  "blog.content.topics": "Topics for posts",
  "blog.admin.topicsAbout": "What your posts are about. Each topic has its own page, and readers can choose one.",
  "blog.admin.back": "Posts",
  "blog.admin.changed": "Changed {when} by {name}",
  "blog.admin.goesUp": "Goes up {when}",
  "blog.admin.wentUp": "Published {when}",
  "blog.admin.waiting": "Waiting for review",
  "blog.admin.nothingWaiting": "Nothing is waiting.",
  "blog.admin.untitled": "Untitled",

  "blog.field.title": "Title",
  "blog.field.body": "Post",
  "blog.field.bodyHint": "Select words to make them bold or a link. Drop photos in wherever you want them: several at once sit side by side.",
  "blog.field.excerpt": "In a sentence or two",
  "blog.field.excerptHint": "For the list of posts and for search engines. Leave it empty to use the first lines.",
  "blog.field.topic": "Main topic",
  "blog.field.noTopic": "No topic",
  "blog.field.alsoAbout": "Also about (optional)",
  "blog.field.alsoAboutHint": "The post is listed under these too.",
  "blog.field.cover": "Main photo",
  "blog.field.author": "Written by",
  "blog.field.featured": "Keep it at the top",
  "blog.field.slug": "Address",
  "blog.field.slugHint": "Made from the title. Changing it breaks links people already have.",
  "blog.field.seo": "Search engines",
  "blog.field.seoTitle": "Title there (optional)",
  "blog.field.seoDescription": "Description there (optional)",
  "blog.field.when": "When",
  "blog.field.whenHint": "Leave it empty for right now. A later time schedules it.",

  "blog.write.save": "Save",
  "blog.write.saveDraft": "Save draft",
  "blog.write.submit": "Send for review",
  "blog.write.withdraw": "Take back",
  "blog.write.publish": "Publish",
  "blog.write.sendBack": "Send back",
  "blog.write.feedback": "What should change?",
  "blog.write.feedbackFrom": "Sent back with a note:",
  "blog.write.unpublish": "Take down",
  "blog.write.unpublishConfirm": "Take this post off the site? It goes back to being a draft.",
  "blog.write.archive": "Archive",
  "blog.write.restore": "Back to drafts",
  "blog.write.delete": "Delete",
  "blog.write.deleteConfirm": "Delete \"{title}\" and all its versions? This can't be undone.",
  "blog.write.preview": "Preview",
  "blog.write.see": "See it on the site",
  "blog.write.publishing": "Publishing",
  "blog.write.about": "About this post",
  "blog.write.onlyRead": "You can read this post but not change it. It's published, or someone else's.",
  "blog.write.inReview": "An editor will read it and publish it, or send it back with a note. You can still change it.",
  "blog.write.words": "{count} words",
  "blog.write.versions": "Versions",

  "blog.versions.title": "Earlier versions",
  "blog.versions.about": "How the post read before each change. Bringing one back keeps today's version here too.",
  "blog.versions.none": "This post hasn't been changed since it was written.",
  "blog.versions.saved": "{when}, by {name}",
  "blog.versions.restore": "Bring this version back",
  "blog.versions.current": "How it reads now",

  "blog.topic.add": "Add a topic",
  "blog.topic.name": "Name",
  "blog.topic.description": "A line about it (optional)",
  "blog.topic.none": "No topics yet. You don't need them for a handful of posts.",
  "blog.topic.posts": "{count} posts",
  "blog.topic.postsOne": "1 post",
  "blog.topic.deleteConfirm": "Delete the topic {name}? Its posts stay.",
  "blog.topic.invalid": "Give the topic a name.",

  "blog.saved.save": "Saved.",
  "blog.saved.submit": "Sent for review.",
  "blog.saved.withdraw": "Back with you, as a draft.",
  "blog.saved.publish": "Published.",
  "blog.saved.schedule": "Scheduled.",
  "blog.saved.sendBack": "Sent back.",
  "blog.saved.unpublish": "Taken off the site.",
  "blog.saved.archive": "Archived.",
  "blog.saved.restore": "It's a draft again.",
  "blog.saved.version": "That version is back.",

  "blog.problem.title": "Give the post a title.",
  "blog.problem.body": "Write something before you publish it.",
  "blog.problem.when": "That isn't a date and time.",
  "blog.problem.conflict": "{name} saved this post while you were writing. Your words are still in the boxes below: copy what you need, then open the post again.",
  "blog.problem.notAllowed": "You can't do that with this post.",
  "blog.problem.notFound": "That post has been deleted.",

  "blog.activity.save": "Changed the post \"{title}\"",
  "blog.activity.add": "Started the post \"{title}\"",
  "blog.activity.submit": "Sent \"{title}\" for review",
  "blog.activity.withdraw": "Took \"{title}\" back from review",
  "blog.activity.publish": "Published \"{title}\"",
  "blog.activity.schedule": "Scheduled \"{title}\" for {when}",
  "blog.activity.sendBack": "Sent \"{title}\" back to its writer",
  "blog.activity.unpublish": "Took down \"{title}\"",
  "blog.activity.archive": "Archived \"{title}\"",
  "blog.activity.restore": "Made \"{title}\" a draft again",
  "blog.activity.version": "Brought back an earlier version of \"{title}\"",
  "blog.activity.delete": "Deleted the post \"{title}\"",
  "blog.activity.topics": "Changed the blog's topics",
} as const;

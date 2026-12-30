// Module shape.
import { defineModule } from "../../core/index.js";

const page = (file: string) => `dist/modules/gallery/routes/${file}.js`;

/**
 * Photos of the place, the food, the work: a page of them, and the
 * featured ones for the home page's showcase. Staff upload, caption, order
 * and hide them in the admin.
 */
export function gallery() {
  return defineModule({
    name: "gallery",
    title: "gallery.title",
    about: "gallery.about",
    icon: "photo",
    package: "tueely",
    permissions: { "gallery.manage": { label: "gallery.permission.manage", roles: ["manager", "editor"] } },
    routes: [
      { id: "gallery.index", path: "gallery", file: page("gallery-page") },
      { id: "gallery.admin", path: "admin/gallery", file: page("admin-gallery"), area: "admin" },
    ],
    nav: [{ route: "gallery.index", label: "gallery.title" }],
    adminNav: [{ route: "gallery.admin", label: "gallery.admin.title", description: "gallery.admin.about", also: "gallery.admin.also", permission: "gallery.manage", group: "website", icon: "photo" }],
    setup: [
      {
        label: "gallery.setup",
        route: "gallery.admin",
        permission: "gallery.manage",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM gallery_photos LIMIT 1").first()) !== null,
      },
    ],
    editors: { "gallery.index": { route: "gallery.admin", permission: "gallery.manage" } },
    migrations: "migrations/gallery",
    content: [{ table: "gallery_photos", title: "gallery.admin.title", name: ["caption", "alt"], edit: { route: "gallery.admin", permission: "gallery.manage" } }],
    vocabulary: GALLERY_VOCABULARY,
  });
}

export const GALLERY_VOCABULARY = {
  "gallery.title": "Gallery",
  "gallery.about": "A page of photos, with the best ones on the home page.",
  "gallery.intro": "A look around.",
  "gallery.empty": "Photos are on their way.",
  "gallery.open": "Show larger: {alt}",
  "gallery.close": "Close",
  "gallery.previous": "Previous photo",
  "gallery.next": "Next photo",
  "gallery.photoOf": "Photo {number} of {count}",

  "gallery.admin.title": "Photos",
  "gallery.admin.about": "The gallery, and the photos featured on the home page.",
  "gallery.admin.also": "photos, pictures, images, gallery",
  "gallery.admin.intro": "Photos on the gallery page, in this order. Featured ones also show on the home page.",
  "gallery.admin.add": "Add a photo",
  "gallery.admin.edit": "Change this photo",
  "gallery.admin.photo": "Photo",
  "gallery.admin.alt": "What it shows",
  "gallery.admin.altHint": "For people who can't see the photo, such as \"Lamb biryani with raita\".",
  "gallery.admin.caption": "Caption (optional)",
  "gallery.admin.link": "Link (optional)",
  "gallery.admin.linkHint": "Where the photo takes people from the home page, such as /contact.",
  "gallery.admin.featured": "Feature on the home page",
  "gallery.admin.visible": "Show on the website",
  "gallery.admin.saved": "Saved.",
  "gallery.admin.added": "Photo added.",
  "gallery.admin.deleted": "Photo deleted.",
  "gallery.admin.delete": "Delete",
  "gallery.admin.deleteConfirm": "Delete this photo?",
  "gallery.admin.hidden": "Hidden",
  "gallery.admin.featuredBadge": "Featured",
  "gallery.admin.empty": "No photos yet. Good ones do more than words: your place, your work, the people.",
  "gallery.setup": "Add photos of your work",
  "gallery.admin.needPhoto": "Choose a photo to upload, or give the address of one.",
  "gallery.admin.needAlt": "Say what the photo shows, for people who can't see it.",
  "gallery.admin.badLink": "Links start with / for a page on this site, or https:// for another site.",
  "gallery.admin.notFound": "That photo is gone. The list now shows the latest.",
  "gallery.activity.added": "Added a photo: {alt}",
  "gallery.activity.deleted": "Deleted a photo: {alt}",

  "gallery.permission.manage": "Change the photos",
} as const;

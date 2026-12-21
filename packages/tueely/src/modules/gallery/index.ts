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
    package: "tueely",
    permissions: { "gallery.manage": { label: "gallery.permission.manage", roles: ["manager"] } },
    routes: [
      { id: "gallery.index", path: "gallery", file: page("gallery-page") },
      { id: "gallery.admin", path: "admin/gallery", file: page("admin-gallery"), area: "admin" },
    ],
    nav: [{ route: "gallery.index", label: "gallery.title" }],
    adminNav: [{ route: "gallery.admin", label: "gallery.admin.title", description: "gallery.admin.about", permission: "gallery.manage" }],
    migrations: "migrations/gallery",
    vocabulary: GALLERY_VOCABULARY,
  });
}

export const GALLERY_VOCABULARY = {
  "gallery.title": "Gallery",
  "gallery.intro": "A look around.",
  "gallery.empty": "Photos are on their way.",
  "gallery.open": "Show larger: {alt}",
  "gallery.close": "Close",
  "gallery.previous": "Previous photo",
  "gallery.next": "Next photo",
  "gallery.photoOf": "Photo {number} of {count}",

  "gallery.admin.title": "Photos",
  "gallery.admin.about": "The gallery, and the photos featured on the home page.",
  "gallery.admin.intro": "Photos on the gallery page, in this order. Featured ones also show on the home page.",
  "gallery.admin.add": "Add a photo",
  "gallery.admin.photo": "Photo",
  "gallery.admin.upload": "Upload a photo",
  "gallery.admin.url": "Or the address of one",
  "gallery.admin.remove": "Remove the photo",
  "gallery.admin.photoHint": "JPEG, PNG, WebP or AVIF.",
  "gallery.admin.alt": "What it shows",
  "gallery.admin.altHint": "For people who can't see the photo, such as \"Lamb biryani with raita\".",
  "gallery.admin.caption": "Caption (optional)",
  "gallery.admin.link": "Link (optional)",
  "gallery.admin.linkHint": "Where the photo takes people from the home page, such as /menu.",
  "gallery.admin.featured": "Feature on the home page",
  "gallery.admin.visible": "Show on the website",
  "gallery.admin.save": "Save",
  "gallery.admin.saved": "Saved.",
  "gallery.admin.added": "Photo added.",
  "gallery.admin.deleted": "Photo deleted.",
  "gallery.admin.delete": "Delete",
  "gallery.admin.deleteConfirm": "Delete this photo?",
  "gallery.admin.up": "Move up",
  "gallery.admin.down": "Move down",
  "gallery.admin.hidden": "Hidden",
  "gallery.admin.featuredBadge": "Featured",
  "gallery.admin.empty": "No photos yet. Add the first one above.",
  "gallery.admin.needPhoto": "Choose a photo to upload, or give the address of one.",
  "gallery.admin.needAlt": "Say what the photo shows, for people who can't see it.",
  "gallery.admin.badLink": "Links start with / for a page on this site, or https:// for another site.",
  "gallery.admin.photoType": "That file isn't a photo the site can show. Use JPEG, PNG, WebP or AVIF.",
  "gallery.admin.photoSize": "That photo is too big. Try a smaller one.",
  "gallery.admin.photoUrl": "Photo addresses start with / or https://.",
  "gallery.admin.notFound": "That photo is gone. The list now shows the latest.",
  "gallery.activity.added": "Added a photo: {alt}",
  "gallery.activity.deleted": "Deleted a photo: {alt}",

  "gallery.permission.manage": "Change the photos",
} as const;

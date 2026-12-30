// What the browser needs to draw a picture of something on the site: see
// core/picture.ts. A page's loader gives it to <PictureButton>.
import type { RouterContextProvider } from "react-router";
import { absoluteUrl, pictureWords, readLook, readPictureLook, siteLogo, siteOrigin, type PictureLook, type PicturePage, type PictureView } from "../core/index.js";
import { getTueely } from "./context.js";
import type { StaffMember } from "./staff.js";

/** For a page visitors see. null when the owner keeps pictures to the team. */
export async function visitorPicture(context: Readonly<RouterContextProvider>, request: Request, page: PicturePage): Promise<PictureView | null> {
  const look = await pictureLook(context);
  return look.visitors ? (await pictures(context, request, null))(page) : null;
}

/** The same for each of a list. */
export async function visitorPictures(context: Readonly<RouterContextProvider>, request: Request): Promise<(page: PicturePage) => PictureView | null> {
  const look = await pictureLook(context);
  return look.visitors ? pictures(context, request, null) : () => null;
}

/** For a page of the admin, with everything there is to choose. */
export async function staffPicture(context: Readonly<RouterContextProvider>, request: Request, staff: StaffMember, page: PicturePage): Promise<PictureView> {
  return (await pictures(context, request, staff))(page);
}

/** The same for each of a list: call what it gives with one after the other. */
export async function staffPictures(context: Readonly<RouterContextProvider>, request: Request, staff: StaffMember): Promise<(page: PicturePage) => PictureView> {
  return pictures(context, request, staff);
}

async function pictureLook(context: Readonly<RouterContextProvider>): Promise<PictureLook> {
  return readPictureLook(await getTueely(context).settings.get<unknown>("core.picture"));
}

async function pictures(context: Readonly<RouterContextProvider>, request: Request, staff: StaffMember | null): Promise<(page: PicturePage) => PictureView> {
  const { site, settings } = getTueely(context);
  const origin = siteOrigin(site, request.url);
  const every = {
    name: site.site.name,
    logo: siteLogo(site.site, readLook(await settings.get<unknown>("core.look"))),
    home: absoluteUrl(origin, "/"),
    look: await pictureLook(context),
    words: pictureWords(site, staff !== null),
    desk: staff && { href: site.href("core.picture"), setsLook: staff.permissions.has("core.look"), shortens: staff.permissions.has("core.pictures") },
  };
  return ({ path, list, title, line, text, photos, plays = false, by }) => ({
    ...every,
    title,
    line: line?.trim() ?? "",
    text: text?.trim() ?? "",
    photos: [...new Set(photos)].filter((photo): photo is string => Boolean(photo)),
    plays,
    by: by?.trim() ?? null,
    page: absoluteUrl(origin, path),
    list: list ? absoluteUrl(origin, list) : null,
  });
}

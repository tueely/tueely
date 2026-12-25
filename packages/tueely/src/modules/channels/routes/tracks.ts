// Everything on a page that plays, for the player. The pages themselves only
// carry what they show: a channel can have hundreds of recordings, and most
// people who look at one don't press play.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely } from "../../../server/index.js";
import { getPage, listSounds } from "../posts.js";
import { playable } from "../ui.js";
import { postView } from "../views.js";

export async function loader({ context, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const page = await getPage(db, { slug: params.page ?? "" });
  if (!page || page.shown === "none") return new Response(null, { status: 404 });
  const tracks = playable((await listSounds(db, page)).map((post) => postView(site, page, post)));
  return Response.json({ tracks }, { headers: { "Cache-Control": "private, max-age=60", "X-Robots-Tag": "noindex" } });
}

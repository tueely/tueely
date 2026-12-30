// Counts that someone listened to a recording for a while. The player says
// so once and doesn't wait for an answer.
import type { ActionFunctionArgs } from "react-router";
import { clientIp, getTueely, overLimit } from "../../../server/index.js";
import { countPlay } from "../posts.js";

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db } = getTueely(context);
  const { page = "", post = "" } = params;
  // The same person again within a few hours is the same listening.
  const key = `${clientIp(request)} ${page}/${post}`;
  if (!(await overLimit(db, { bucket: "channels.listens", key, limit: 1, windowMinutes: 6 * 60 }))) await countPlay(db, page, post);
  return new Response(null, { status: 204 });
}

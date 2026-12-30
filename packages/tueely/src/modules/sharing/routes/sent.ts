// Counts that someone passed a flyer on. The page asks for it and doesn't
// wait for an answer.
import type { ActionFunctionArgs } from "react-router";
import { clientIp, getTueely, overLimit } from "../../../server/index.js";
import { countSend } from "../server.js";

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db } = getTueely(context);
  if (!(await overLimit(db, { bucket: "sharing.presses", key: clientIp(request), limit: 20, windowMinutes: 60 }))) await countSend(db, params.flyer ?? "");
  return new Response(null, { status: 204 });
}

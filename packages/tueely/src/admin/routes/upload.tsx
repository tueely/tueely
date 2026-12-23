// Takes a photo dropped into the editor, and answers with its address. For
// anyone signed in to the admin: what it can be used in has its own check.
import type { ActionFunctionArgs } from "react-router";
import { getTueely, requireStaff, saveUpload } from "../../server/index.js";

export async function action({ context, request }: ActionFunctionArgs) {
  await requireStaff(context, request);
  const tueely = getTueely(context);
  const { site } = tueely;
  const file = (await request.formData()).get("photo");
  if (!(file instanceof File) || file.size === 0) return Response.json({ message: site.t("core.photo.type") }, { status: 400 });
  const saved = await saveUpload(tueely, file);
  if (!saved.ok) return Response.json({ message: site.t(`core.photo.${saved.problem}`) }, { status: 400 });
  return Response.json({ url: saved.url });
}

// Keeps what someone chose while making a picture: what pictures usually
// look like, or a short address to put on it. See ui/picture/maker.tsx.
import type { ActionFunctionArgs } from "react-router";
import { absoluteUrl, parseJson, printedAddress, readPictureLook, siteOrigin } from "../../core/index.js";
import { addShortAddress, formText, getTueely, logActivity, requireStaff } from "../../server/index.js";

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request);
  const tueely = getTueely(context);
  const { db, site, settings } = tueely;
  const form = await request.formData();
  const isLook = formText(form, "intent", 10) === "look";
  if (!staff.permissions.has(isLook ? "core.look" : "core.pictures")) return Response.json({ ok: false, message: site.t("core.admin.noAccess") }, { status: 403 });
  if (isLook) {
    await settings.set("core.picture", readPictureLook(parseJson(formText(form, "look", 1000))));
    await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.picture") });
    return Response.json({ ok: true });
  }
  const added = await addShortAddress(tueely, { name: formText(form, "name", 120), target: formText(form, "target", 500), title: formText(form, "title", 120) });
  const url = absoluteUrl(siteOrigin(site, request.url), `/${added.name}`);
  if (!added.ok) return Response.json({ ok: false, message: site.t(`core.pictures.problem.${added.problem}`, { address: printedAddress(url) }) }, { status: 400 });
  await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.short", { address: `/${added.name}` }) });
  return Response.json({ ok: true, address: printedAddress(url) });
}

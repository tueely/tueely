// How one section will look, for the editor, before it's saved, and what it
// shows from elsewhere, to change from there.
import type { ActionFunctionArgs } from "react-router";
import { formText, requireStaff } from "../../../server/index.js";
import { sectionContents } from "../section-contents.js";
import { sectionViews } from "../section-data.js";
import { readSection } from "../section.js";

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  let section = null;
  try {
    section = readSection(JSON.parse(formText(await request.formData(), "section", 200_000)));
  } catch {
    // Not from the editor.
  }
  if (!section) return Response.json({ view: null, contents: null });
  const [[view], contents] = await Promise.all([sectionViews(context, request, [{ ...section, on: true }]), sectionContents(context, staff, section)]);
  return Response.json({ view: view ?? null, contents });
}

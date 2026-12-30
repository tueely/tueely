// Where an open editor says it's still open, and learns who else has the
// same thing open. See server/editing.ts and <EditingLock>.
import type { ActionFunctionArgs } from "react-router";
import { formText, getTueely, holdEditing, letGoEditing, requireStaff } from "../../server/index.js";

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request);
  const { db } = getTueely(context);
  const form = await request.formData();
  const what = formText(form, "what", 120);
  const tab = formText(form, "tab", 60);
  const intent = formText(form, "intent", 10);
  if (!what || !tab) return Response.json({ holder: null }, { status: 400 });
  if (intent === "leave") {
    await letGoEditing(db, what, tab);
    return Response.json({ holder: null });
  }
  return Response.json({ holder: await holdEditing(db, { what, tab, staff }, { take: intent === "take", left: formText(form, "left", 60) }) });
}

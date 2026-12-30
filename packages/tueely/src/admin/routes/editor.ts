// Where the page someone is looking at on the site is changed, for the
// button staff have there.
import type { LoaderFunctionArgs } from "react-router";
import { editorOf, getTueely, requireStaff } from "../../server/index.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request);
  const path = new URL(request.url).searchParams.get("page") ?? "";
  return Response.json({ href: path.startsWith("/") ? await editorOf(getTueely(context), path, staff.permissions) : null });
}

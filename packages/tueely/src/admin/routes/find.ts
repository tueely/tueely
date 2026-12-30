// What "Find a page" looks through: /admin/find has every page someone can go
// to, and /admin/find?q=camp the things with that in their name.
import type { LoaderFunctionArgs } from "react-router";
import { requireStaff } from "../../server/index.js";
import { finderPages, findThings } from "../find.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request);
  const typed = new URL(request.url).searchParams.get("q");
  return Response.json({ found: typed === null ? await finderPages(context, staff) : await findThings(context, staff, typed.slice(0, 100)) });
}

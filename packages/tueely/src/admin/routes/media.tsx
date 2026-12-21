// Serves photos uploaded in the admin: /media/<id>.<ext>.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely, serveMedia } from "../../server/index.js";

export function loader({ context, params }: LoaderFunctionArgs) {
  return serveMedia(getTueely(context), params["*"] ?? "");
}

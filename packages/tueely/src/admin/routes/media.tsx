// Serves what was uploaded in the admin: photos at /media/<id>.<ext>, and
// other files, such as a recording, at /media/<id>/<name>. A video's picture
// from YouTube or Vimeo is at /media/youtube/<id>.jpg.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely, serveFile, serveMedia, servePoster } from "../../server/index.js";

export function loader({ context, request, params }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const path = params["*"] ?? "";
  const [id = "", name] = path.split("/");
  if (!name) return serveMedia(tueely, path);
  return id === "youtube" || id === "vimeo" ? servePoster(tueely, request, id, name) : serveFile(tueely, request, id);
}

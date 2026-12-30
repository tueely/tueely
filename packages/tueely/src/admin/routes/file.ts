// Gives staff a file someone sent with a form, if they may read the answers.
import type { LoaderFunctionArgs } from "react-router";
import { serveStaffFile } from "../../server/index.js";

export function loader({ context, request, params }: LoaderFunctionArgs) {
  return serveStaffFile(context, request, params.file ?? "");
}

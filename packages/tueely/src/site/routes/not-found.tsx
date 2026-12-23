// Any address the site has nothing at.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely, missingPage } from "../../server/index.js";

export function loader({ context }: LoaderFunctionArgs) {
  throw missingPage(getTueely(context).site);
}

export default function NotFound() {
  return null;
}

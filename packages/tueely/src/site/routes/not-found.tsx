// Any address the site has nothing at.
import type { LoaderFunctionArgs } from "react-router";
import { getTueely } from "../../server/index.js";
import { nowhere } from "../nowhere.js";

export function loader({ context, request }: LoaderFunctionArgs) {
  throw nowhere(getTueely(context).site, request);
}

export default function NotFound() {
  return null;
}

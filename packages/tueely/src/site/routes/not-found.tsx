// Any address the site has nothing at.
import type { LoaderFunctionArgs } from "react-router";
import { PAGE_TOP } from "../../ui/index.js";
import { nowhere } from "../nowhere.js";

export const handle = PAGE_TOP;

export async function loader({ context, request }: LoaderFunctionArgs) {
  throw await nowhere(context, request);
}

export default function NotFound() {
  return null;
}

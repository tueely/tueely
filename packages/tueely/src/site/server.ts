/**
 * import { loader } from "tueely/site/server"
 *
 * The loader of the default root layout. A site's app/root.tsx passes both on:
 *
 *   import "../theme.css";
 *   export { default, ErrorBoundary, Layout, meta } from "tueely/site";
 *   export { loader } from "tueely/site/server";
 */
import type { LoaderFunctionArgs } from "react-router";
import { getFrameData } from "./frame.js";

export { getFrameData } from "./frame.js";
export type { FrameData } from "./frame.js";

export function loader({ context, request }: LoaderFunctionArgs) {
  return getFrameData(context, request);
}

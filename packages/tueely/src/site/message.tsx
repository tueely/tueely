// What shows in place of a page: nothing at the address, or something broke.
import { isRouteErrorResponse, useRouteError, useRouteLoaderData } from "react-router";
import { MessagePage, waysOn } from "../ui/index.js";
import type { FrameData } from "./frame.js";

/** For when nothing of the site could be read, its words neither. */
const PLAIN = {
  "core.notFound.title": "Nothing here",
  "core.notFound.text": "The page may have moved, or the address has a typo in it.",
  "core.error.title": "That didn't work",
  "core.error.text": "Something went wrong on our side. Try again in a minute.",
  "core.error.home": "Go to the home page",
} as const;

/** An error, drawn where the page would have been. A page that knows what's missing says so: "That dish isn't on the menu any more." */
export function PageMessage() {
  const error = useRouteError();
  const frame = useRouteLoaderData("root") as Partial<FrameData> | undefined;
  const words = { ...PLAIN, ...frame?.words };
  const missing = isRouteErrorResponse(error) && error.status === 404;
  // React Router's own, for an address no page has, is for developers.
  const said = missing && !isInternal(error) && typeof error.data === "string" ? error.data : "";
  return (
    <MessagePage
      title={words[missing ? "core.notFound.title" : "core.error.title"]}
      text={said || words[missing ? "core.notFound.text" : "core.error.text"]}
      links={waysOn(words["core.error.home"], frame?.nav)}
    />
  );
}

const isInternal = (error: object) => (error as { readonly internal?: boolean }).internal === true;

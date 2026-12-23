// What shows in place of a page: nothing at the address, or something broke.
import { isRouteErrorResponse, useRouteError, useRouteLoaderData } from "react-router";
import type { NavLink } from "../core/index.js";
import type { MissingPage } from "../server/index.js";
import { MessagePage } from "../ui/index.js";
import type { FrameData } from "./frame.js";

/** Where to go from a page that isn't there: home, and the first page of the menu that isn't home too. */
export function waysOn(home: string, nav: readonly NavLink[] = []): NavLink[] {
  return [{ href: "/", label: home }, ...nav.filter((link) => link.href !== "/").slice(0, 1)];
}

/** An error, drawn where the page would have been. Pages use it as their ErrorBoundary. */
export function PageMessage() {
  const error = useRouteError();
  const frame = useRouteLoaderData("root") as Partial<FrameData> | undefined;
  const response = isRouteErrorResponse(error) ? error : null;
  const missing = response?.status === 404;
  const sent = response?.data as MissingPage | string | undefined;
  const words = frame?.words as FrameData["words"] | undefined;
  const title = typeof sent === "object" && sent?.title ? sent.title : (words?.[missing ? "core.notFound.title" : "core.error.title"] ?? (missing ? "Nothing here" : "That didn't work"));
  const text =
    typeof sent === "object" && sent?.text
      ? sent.text
      : typeof sent === "string" && sent && missing
        ? sent
        : (words?.[missing ? "core.notFound.text" : "core.error.text"] ?? "");
  const home = typeof sent === "object" && sent?.home ? sent.home : (words?.["core.error.home"] ?? "Go to the home page");
  return <MessagePage title={title} text={text} links={waysOn(home, frame?.nav)} />;
}

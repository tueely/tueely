// The way back to a page someone is changing, from the things it shows. A
// program on the home page has an editor of its own: whoever goes there from
// the home page's editor finds that page at the top, until they go anywhere
// else in the admin.
import { useEffect, useState } from "react";
import { Link, useLocation, type LinkProps } from "react-router";

const KEPT = "tueely-part-of";

interface PartOf {
  /** The page they came from, with the section they had open: "/admin/website/pages/12#section-abc". */
  readonly href: string;
  readonly title: string;
  /** The part of the admin they went to. Outside it this is forgotten. */
  readonly area: string;
}

export interface PartOfLinkProps extends Omit<LinkProps, "to"> {
  readonly to: string;
  /** Where to come back to: its title, and a place on it. */
  readonly from: { readonly title: string; readonly at?: string };
  /** The list it's in, such as "/admin/services". Default: where the link goes. */
  readonly area?: string | undefined;
}

/** A link from a page's editor to that of something it shows. */
export function PartOfLink({ to, from, area, onClick, ...link }: PartOfLinkProps) {
  const { pathname } = useLocation();
  return (
    <Link
      {...link}
      to={to}
      onClick={(event) => {
        onClick?.(event);
        keep({ href: `${pathname}${from.at ? `#${from.at}` : ""}`, title: from.title, area: bare(area ?? to) });
      }}
    />
  );
}

/** The page someone came from, while they're changing something it shows. */
export function usePartOf(): PartOf | null {
  const { pathname } = useLocation();
  const [partOf, setPartOf] = useState<PartOf | null>(null);
  useEffect(() => {
    const kept = read();
    if (!kept) return setPartOf(null);
    if (pathname === kept.area || pathname.startsWith(`${kept.area}/`)) return setPartOf(kept);
    keep(null);
    setPartOf(null);
  }, [pathname]);
  return partOf;
}

const bare = (href: string) => href.replace(/[?#].*$/, "");

function keep(partOf: PartOf | null) {
  try {
    if (partOf) sessionStorage.setItem(KEPT, JSON.stringify(partOf));
    else sessionStorage.removeItem(KEPT);
  } catch {
    // No storage: the browser's own back button does it.
  }
}

function read(): PartOf | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as PartOf | null;
    return kept && typeof kept.href === "string" && typeof kept.title === "string" && typeof kept.area === "string" ? kept : null;
  } catch {
    return null;
  }
}

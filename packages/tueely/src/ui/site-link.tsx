// A link the owner typed: to a page of the site, a file, or another site.
import type { ReactNode } from "react";
import { Link } from "react-router";

export interface SiteLinkProps {
  readonly href: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A file, which the browser has to open itself: "/media/3f2a.pdf". */
const isFile = (href: string) => /\.[a-z0-9]{2,5}([?#]|$)/i.test(href);

export function SiteLink({ href, className, children }: SiteLinkProps) {
  if (href.startsWith("/") && !isFile(href)) {
    return (
      <Link to={href} prefetch="intent" className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className} {...(/^(https?:|\/)/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  );
}

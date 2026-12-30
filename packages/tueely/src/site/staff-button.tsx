// "Edit this page", for staff only: from any page of the site to where it's
// changed. Only a browser someone has used the admin with asks the server
// for it, so visitors' pages cost no more and are the same for everybody.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { IconWrite, mayBeStaff, rememberStaff } from "../ui/index.js";

export interface StaffButtonProps {
  readonly edit: { readonly address: string; readonly label: string };
}

export function StaffButton({ edit: { address, label } }: StaffButtonProps) {
  const { pathname } = useLocation();
  const [found, setFound] = useState<{ readonly page: string; readonly href: string } | null>(null);
  useEffect(() => {
    // The admin shows pages of the site inside its own.
    if (!mayBeStaff() || window.self !== window.top) return;
    const stop = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`${address}?page=${encodeURIComponent(pathname)}`, { redirect: "manual", signal: stop.signal });
        // Sent on to sign in: they aren't signed in any more.
        if (response.type === "opaqueredirect") rememberStaff(false);
        if (!response.ok) return;
        const { href } = (await response.json()) as { href: string | null };
        setFound(href ? { page: pathname, href } : null);
      } catch {
        // No connection, or they went on to another page.
      }
    })();
    return () => stop.abort();
  }, [address, pathname]);
  if (found?.page !== pathname) return null;
  return (
    <Link
      to={found.href}
      className="type-label fixed left-4 bottom-[calc(1rem+env(safe-area-inset-bottom)+var(--player-height,0px)+var(--strip-height,0px))] z-30 inline-flex h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm text-ink-foreground shadow-lg shadow-ink/25 ring-1 ring-ink-foreground/30 hover:bg-ink/88 sm:left-6 sm:bottom-[calc(1.5rem+var(--player-height,0px))] print:hidden"
    >
      <IconWrite className="size-4.5" />
      {label}
    </Link>
  );
}

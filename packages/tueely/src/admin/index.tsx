// The admin's frame and the parts its pages share. Module admin pages use
// these too, so every admin page looks and works the same.
import type { ReactNode } from "react";
import { Form, isRouteErrorResponse, Link, useRouteError } from "react-router";
import { Notice } from "../ui/index.js";

/** The admin frame's route id, for useRouteLoaderData. */
export const ADMIN_LAYOUT_ID = "core.adminLayout";

export interface AdminPageProps {
  readonly title: string;
  readonly description?: ReactNode;
  /** Buttons or links beside the title. */
  readonly actions?: ReactNode;
  /** A link back, such as to the list from an item. */
  readonly back?: { readonly href: string; readonly label: string };
  readonly children: ReactNode;
}

/** One admin page: its title, then its content. */
export function AdminPage({ title, description, actions, back, children }: AdminPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          {back ? (
            <Link to={back.href} className="text-sm text-muted-foreground hover:text-primary">
              ← {back.label}
            </Link>
          ) : null}
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
          {description ? <p className="max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

export interface AdminSectionProps {
  readonly title?: string;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** A card on an admin page. */
export function AdminSection({ title, description, actions, children, className }: AdminSectionProps) {
  return (
    <section className={`rounded-card border border-border bg-card p-5 ${className ?? ""}`}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title ? <h2 className="text-lg font-semibold text-foreground">{title}</h2> : null}
            {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Classes for a table on an admin page. */
export const adminTable = {
  table: "w-full border-collapse text-sm",
  head: "border-b border-border text-left text-xs font-medium uppercase tracking-wide text-muted-foreground",
  headCell: "px-3 py-2 font-medium",
  row: "border-b border-border last:border-0 align-top",
  cell: "px-3 py-2.5",
};

/** "Saved." after a change, or what went wrong. */
export function ActionNotice({ result, saved }: { result: { ok: boolean; message?: string } | undefined | null; saved: string }) {
  if (!result) return null;
  return <Notice tone={result.ok ? "success" : "danger"}>{result.ok ? (result.message ?? saved) : result.message}</Notice>;
}

/**
 * Shown in the admin's frame when a page can't be shown: no access, or
 * something broke. Admin pages export it as their ErrorBoundary.
 */
export function AdminErrorBoundary() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? typeof error.data === "string" && error.data
      ? error.data
      : `${error.status} ${error.statusText}`
    : "Something went wrong.";
  return (
    <div className="flex flex-col gap-4">
      <Notice tone="danger">{message}</Notice>
    </div>
  );
}

/**
 * The words a page needs, looked up on the server: the browser has no
 * wording of its own. `words["catalog.field.name"]` in the page.
 */
export function wordsFor<const K extends string>(t: (key: string) => string, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as Record<K, string>;
}

export interface StaffScreenProps {
  /** From staffScreen(context, staff) in the page's loader. */
  readonly frame: {
    readonly siteName: string;
    readonly staffName: string;
    readonly admin: string;
    readonly signOut: string;
    readonly words: { readonly admin: string; readonly signOut: string };
  };
  readonly title: string;
  /** Buttons or links in the bar. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** A full-screen staff page, such as the till: a bar with who's signed in, then the page. */
export function StaffScreen({ frame, title, actions, children }: StaffScreenProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
        <span className="flex items-baseline gap-2">
          <h1 className="font-display text-lg font-semibold text-foreground">{title}</h1>
          <span className="text-sm text-muted-foreground">{frame.siteName}</span>
        </span>
        <span className="flex flex-wrap items-center gap-3 text-sm">
          {actions}
          <span className="text-muted-foreground">{frame.staffName}</span>
          <Link to={frame.admin} className="text-foreground hover:text-primary">
            {frame.words.admin}
          </Link>
          <Form method="post" action={frame.signOut} reloadDocument>
            <button type="submit" className="text-foreground hover:text-primary">
              {frame.words.signOut}
            </button>
          </Form>
        </span>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}

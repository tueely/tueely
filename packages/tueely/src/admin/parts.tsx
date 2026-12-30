// The parts admin pages are made of. Every module's pages use these, so
// they all look and work the same.
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Form, isRouteErrorResponse, Link, useActionData, useBlocker, useLocation, useNavigation, useRouteError, useRouteLoaderData } from "react-router";
import { Button, buttonClass, IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp, IconButton, IconChevronDown, IconDone, ImageField, Notice, showAnswer, type ImageFieldProps } from "../ui/index.js";
import type { Vocabulary } from "../core/index.js";
import type { AdminFrameData } from "./data.js";
import { usePartOf } from "./part-of.js";

/** The admin frame's route id, for useRouteLoaderData. */
export const ADMIN_LAYOUT_ID = "core.adminLayout";

/** The frame's data: who's signed in, the links they have, and the words every admin page shares. */
export function useAdminFrame(): AdminFrameData | undefined {
  const frame = useRouteLoaderData(ADMIN_LAYOUT_ID) as AdminFrameData | undefined;
  const drawsLook = useDrawsLook();
  return frame && !drawsLook ? withoutLook(frame) : frame;
}

/**
 * Whether the site draws the look chosen on the Look page. Its root layout
 * does when it's tueely/site's, or one of its own that returns the data
 * from getFrameData. On any other site that page would change nothing.
 */
export function useDrawsLook(): boolean {
  const root = useRouteLoaderData("root");
  return typeof root === "object" && root !== null && "look" in root;
}

/** The frame without its links to the Look page. See useDrawsLook. */
function withoutLook(frame: AdminFrameData): AdminFrameData {
  const keep = (link: { readonly href: string }) => link.href !== frame.look;
  return { ...frame, links: frame.links.filter(keep), groups: frame.groups.map((group) => ({ ...group, links: group.links.filter(keep) })).filter((group) => group.links.length > 0) };
}

/** A word every admin page shares, such as "core.admin.save". */
export function useAdminWords(): (key: string, values?: Readonly<Record<string, string | number>>) => string {
  const words = useAdminFrame()?.shared as Readonly<Record<string, string>> | undefined;
  return (key, values) => fillWords(words?.[key] ?? key, values ?? {});
}

/** Puts values into words: fillWords("Delete {name}?", { name: "Tea" }). */
export function fillWords(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/**
 * The words a page needs, looked up on the server: the browser has no
 * wording of its own. `words["catalog.field.name"]` in the page.
 */
export function wordsFor<const K extends string>(t: (key: string) => string, keys: readonly K[]): Record<K, string> {
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as Record<K, string>;
}

/** Every word of a module's whose key starts with a prefix: wordsUnder(site.t, BLOG_VOCABULARY, "blog.admin."). */
export function wordsUnder<V extends Vocabulary, const P extends string>(t: (key: string) => string, vocabulary: V, ...prefixes: readonly P[]): Record<Extract<keyof V, `${P}${string}`>, string> {
  const keys = Object.keys(vocabulary).filter((key) => prefixes.some((prefix) => key.startsWith(prefix)));
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as Record<Extract<keyof V, `${P}${string}`>, string>;
}

export interface AdminPageProps {
  readonly title: string;
  readonly description?: ReactNode;
  /** Buttons or links beside the title. */
  readonly actions?: ReactNode;
  /** A link back, such as to the list from an item. */
  readonly back?: { readonly href: string; readonly label: string };
  readonly children: ReactNode;
  /** Narrower, for a page that's only a form. */
  readonly narrow?: boolean;
}

/** One admin page: its title, then its content. */
export function AdminPage({ title, description, actions, back: usual, children, narrow = false }: AdminPageProps) {
  const word = useAdminWords();
  // From a page's editor to something on it: back is that page.
  const partOf = usePartOf();
  const back = partOf ? { href: partOf.href, label: word("core.admin.backTo", { page: partOf.title }) } : usual;
  return (
    <div className={`flex flex-col gap-6 ${narrow ? "max-w-3xl" : ""}`}>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-1">
        <div className="min-w-0">
          {back ? (
            <Link to={back.href} className="tap-box mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
              <IconArrowLeft className="size-4" />
              {back.label}
            </Link>
          ) : null}
          <h1 className="display-md break-words">{title}</h1>
          {description ? <div className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground">{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

export interface AdminSectionProps {
  /** So that a link can go straight to it: `/admin/orders/12#send`. */
  readonly id?: string;
  readonly title?: string;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  /** No space around the content, for a table that runs to the edges. */
  readonly flush?: boolean;
}

/** A panel on an admin page. */
export function AdminSection({ id, title, description, actions, children, className, flush = false }: AdminSectionProps) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-24 overflow-clip rounded-[min(var(--radius-card),1rem)] border border-border bg-card ${flush ? "" : "p-5 sm:px-6 sm:pb-6"} ${className ?? ""}`}>
      {title || actions ? (
        <div className={`flex flex-wrap items-start justify-between gap-x-6 gap-y-3 ${flush ? "border-b border-border px-5 pb-4 pt-5 sm:px-6" : "mb-5"}`}>
          <div>
            {title ? <h2 className="text-lg font-bold leading-snug">{title}</h2> : null}
            {description ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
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
  table: "w-full border-collapse text-[0.9375rem]",
  head: "border-b border-border text-left text-[0.8125rem] text-muted-foreground",
  headCell: "whitespace-nowrap px-3 py-2.5 font-semibold first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6",
  row: "border-b border-border align-top last:border-0",
  cell: "px-3 py-3.5 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6",
};

/**
 * "Saved." after a change, or what went wrong. The button can be a long way
 * down the page from it. A mistake is then brought into view, and "Saved."
 * also shows for a moment at the foot of the screen, where they're looking.
 */
export function ActionNotice({ result, saved }: { result: { ok: boolean; message?: string | undefined } | undefined | null; saved: string }) {
  const box = useRef<HTMLDivElement>(null);
  const answer = useActionData<unknown>();
  const [unseen, setUnseen] = useState<unknown>();
  useEffect(() => {
    const notice = box.current;
    if (!answer || !notice) return;
    if (notice.querySelector('[role="alert"]')) showAnswer(notice.closest("main") ?? notice);
    else if (notice.getBoundingClientRect().bottom < 64) setUnseen(answer);
  }, [answer]);
  if (!result) return null;
  const words = result.ok ? (result.message ?? saved) : result.message;
  return (
    <div ref={box}>
      <Notice tone={result.ok ? "success" : "danger"}>{words}</Notice>
      {result.ok && answer && unseen === answer ? (
        // The notice above has been read out already: this is for the eyes.
        <p
          aria-hidden="true"
          className="tueely-brief pointer-events-none fixed inset-x-4 bottom-34 z-40 mx-auto flex w-fit items-center gap-2.5 rounded-[min(var(--radius-control),0.875rem)] bg-ink px-4.5 py-3 text-[0.9375rem] font-semibold leading-snug text-ink-foreground shadow-[0_10px_30px_-10px] shadow-ink/50 lg:left-[17.5rem] print:hidden"
        >
          <IconDone className="size-5 shrink-0" />
          {words}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Shown in the admin's frame when a page can't be shown: no access, or
 * something broke. Admin pages export it as their ErrorBoundary.
 */
export function AdminErrorBoundary() {
  const error = useRouteError();
  const word = useAdminWords();
  const frame = useAdminFrame();
  const answer = isRouteErrorResponse(error) ? error : null;
  const said: unknown = typeof answer?.data === "string" ? answer.data : answer?.data?.title;
  const title = answer?.status === 404 ? "core.notFound.title" : answer?.status === 403 ? "core.admin.noAccessTitle" : "core.error.title";
  return (
    <AdminPage title={word(title)} description={typeof said === "string" && said ? said : answer ? `${answer.status} ${answer.statusText}` : word("core.error.text")}>
      {frame ? (
        <Link to={frame.home} className={`${buttonClass("secondary")} self-start`}>
          {word("core.admin.backHome")}
        </Link>
      ) : null}
    </AdminPage>
  );
}

/** When a list has nothing in it yet: what will be here, and the way to start. */
export function EmptyState({ children, action }: { readonly children: ReactNode; readonly action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-5 px-6 py-14 text-center">
      <p className="max-w-md text-balance text-[0.9375rem] leading-relaxed text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

/** Short facts on one line, set apart by space, since many have commas of their own. Empty ones are left out. */
export function Facts({ items, className }: { readonly items: readonly (string | null | false | undefined)[]; readonly className?: string }) {
  return (
    <span className={`flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground ${className ?? ""}`}>
      {items.map((item, index) => (item ? <span key={index}>{item}</span> : null))}
    </span>
  );
}

export interface FilterTab {
  readonly href: string;
  readonly label: string;
  readonly active: boolean;
  readonly count?: number | null;
}

/** Ways to look at a list: "New", "Upcoming", "All". */
export function FilterTabs({ label, tabs }: { readonly label: string; readonly tabs: readonly FilterTab[] }) {
  const strip = useRef<HTMLElement>(null);
  const active = tabs.findIndex((tab) => tab.active);
  // On a phone the strip scrolls: bring the one that's showing into view.
  useEffect(() => {
    const tab = strip.current?.querySelectorAll("li")[active];
    if (strip.current && tab) strip.current.scrollLeft = tab.offsetLeft - strip.current.offsetLeft - (strip.current.clientWidth - tab.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={strip} aria-label={label} className="-mb-1 overflow-x-auto [scrollbar-width:none]">
      <ul className="flex gap-1.5">
        {tabs.map((tab) => (
          <li key={tab.href}>
            <Link
              to={tab.href}
              preventScrollReset
              aria-current={tab.active ? "page" : undefined}
              className={`flex items-center gap-2 whitespace-nowrap rounded-control px-3.5 py-2 text-sm font-semibold transition-colors ${tab.active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-card hover:text-foreground"}`}
            >
              {tab.label}
              {tab.count ? <span className={`type-figures rounded-full px-1.5 text-xs leading-5 ${tab.active ? "bg-background/20" : "bg-accent text-accent-foreground"}`}>{tab.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface SaveBarProps {
  readonly children?: ReactNode;
  /** The main button's words. Default "Save". */
  readonly label?: string;
  /** Set when the form belongs to another part of the page. */
  readonly form?: string;
  readonly name?: string;
  readonly value?: string;
}

/** The buttons at the end of a long form. They stay in view while it scrolls. */
export function SaveBar({ children, label, ...button }: SaveBarProps) {
  const word = useAdminWords();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2.5 rounded-[min(var(--radius-card),1rem)] border border-border bg-card p-3 shadow-[0_10px_30px_-10px] shadow-ink/30 sm:bottom-5 sm:px-4">
      <Button {...button} disabled={busy}>
        {label ?? word("core.admin.save")}
      </Button>
      {children}
    </div>
  );
}

export interface ActionButtonProps extends Omit<ComponentProps<typeof Button>, "form"> {
  /** Sent as hidden fields: { intent: "delete", id }. */
  readonly fields: Readonly<Record<string, string>>;
  /** Asked before it's sent, for what can't be undone. */
  readonly confirm?: string;
  readonly action?: string;
}

/** A button that's a form of its own: delete, publish, move. */
export function ActionButton({ fields, confirm: question, action, children, ...button }: ActionButtonProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <Form
      method="post"
      {...(action ? { action } : {})}
      preventScrollReset
      className="contents"
      onSubmit={(event) => {
        if (question && !window.confirm(question)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button size="sm" tone="secondary" disabled={busy} {...button}>
        {children}
      </Button>
    </Form>
  );
}

export interface MoveButtonsProps {
  readonly id: string;
  /** Says which row to someone who can't see it. */
  readonly name: string;
  readonly first: boolean;
  readonly last: boolean;
  /** For things laid out side by side: the arrows point left and right. */
  readonly across?: boolean;
}

/** One up, one down, for the order of a list. The page's action gets { intent: "move", id, by }. */
export function MoveButtons({ id, name, first, last, across = false }: MoveButtonsProps) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <span className="inline-flex">
      {[
        { label: fillWords(word("core.admin.up"), { name }), by: "-1", off: first, Icon: across ? IconArrowLeft : IconArrowUp },
        { label: fillWords(word("core.admin.down"), { name }), by: "1", off: last, Icon: across ? IconArrowRight : IconArrowDown },
      ].map(({ label, by, off, Icon }) => (
        <Form key={by} method="post" preventScrollReset className="contents">
          <input type="hidden" name="intent" value="move" />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="by" value={by} />
          <IconButton type="submit" aria-label={label} disabled={busy || off} className="min-h-9!">
            <Icon className="size-4" />
          </IconButton>
        </Form>
      ))}
    </span>
  );
}

export interface UnsavedGuardProps {
  /** The form's id. */
  readonly form: string;
  /** What to ask while something else is going on, such as files being sent. A page can only have one of these, so it's asked here too. */
  readonly busy?: string | null | undefined;
}

/** Asks before leaving a form with changes that aren't saved. */
export function UnsavedGuard({ form, busy = null }: UnsavedGuardProps) {
  const unsaved = useAdminWords()("core.admin.leave");
  const text = busy ?? unsaved;
  const changed = useRef(false);
  const going = useRef(busy);
  going.current = busy;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (changed.current || going.current !== null) && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    // The form itself, too: a field that sets its own value says so with an event on it.
    const belongs = (target: EventTarget | null) => target instanceof HTMLElement && (target.id === form || (target as HTMLInputElement).form?.id === form);
    const edited = (event: Event) => {
      if (belongs(event.target)) changed.current = true;
    };
    const sent = (event: Event) => {
      if ((event.target as HTMLFormElement).id === form) changed.current = false;
    };
    const leaving = (event: BeforeUnloadEvent) => {
      if (changed.current || going.current !== null) event.preventDefault();
    };
    document.addEventListener("input", edited);
    document.addEventListener("submit", sent, true);
    window.addEventListener("beforeunload", leaving);
    return () => {
      document.removeEventListener("input", edited);
      document.removeEventListener("submit", sent, true);
      window.removeEventListener("beforeunload", leaving);
    };
  }, [form]);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(text)) {
      changed.current = false;
      blocker.proceed();
    } else blocker.reset();
  }, [blocker, text]);
  return null;
}

export interface EditRowProps {
  /** What it is, seen while it's closed. */
  readonly summary: ReactNode;
  /** "Edit". */
  readonly label: string;
  /** Beside it, such as the buttons that move it. Outside the part that opens. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** A row in a list that opens to the form that changes it. */
export function EditRow({ summary, label, actions, children }: EditRowProps) {
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const state = useNavigation().state;
  const { key } = useLocation();
  // Close once it's saved: the row itself shows the change.
  const sent = useRef(false);
  useEffect(() => {
    if (state === "submitting" && panel.current?.contains(document.activeElement)) sent.current = true;
    if (state === "idle" && sent.current) {
      sent.current = false;
      if (!document.querySelector('main [role="alert"]')) setOpen(false);
    }
  }, [state, key]);
  return (
    <li className="border-b border-border last:border-0">
      <div className="flex items-center hover:bg-muted/50">
        <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)} className={`flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-4 pl-5 text-left sm:pl-6 ${actions ? "pr-2" : "pr-5 sm:pr-6"}`}>
          <span className="flex min-w-0 flex-1 items-center gap-4">{summary}</span>
          <span className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
            <span className="hidden sm:inline">{label}</span>
            <IconChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} label={label} />
          </span>
        </button>
        {actions ? <span className="flex-none pr-3 sm:pr-4">{actions}</span> : null}
      </div>
      <div ref={panel} id={panelId} hidden={!open} className="border-t border-border bg-muted/40 px-5 py-6 sm:px-6">
        {children}
      </div>
    </li>
  );
}

/** A photo field with the admin's own words. The action reads it with readImageField. */
export function PhotoField({ hint, ...props }: Omit<ImageFieldProps, "words"> & { readonly hint?: string }) {
  const word = useAdminWords();
  return <ImageField {...props} words={{ upload: word("core.photo.upload"), url: word("core.photo.url"), remove: word("core.photo.remove"), hint: hint ?? word("core.photo.hint") }} />;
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

/**
 * A full-screen staff page, such as the till: a bar with who's signed in,
 * then the page. The bar is `--bar` tall on a wide screen, for a page that
 * keeps something in place under it.
 */
export function StaffScreen({ frame, title, actions, children }: StaffScreenProps) {
  const link = "tap-box font-semibold underline-offset-4 hover:underline";
  return (
    <div className="flex min-h-dvh flex-col bg-muted [--bar:3.75rem]">
      <header className="on-ink sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 lg:h-(--bar) lg:flex-nowrap lg:px-6 lg:py-0 print:hidden">
        <span className="flex items-baseline gap-3">
          <h1 className="display-xs">{title}</h1>
          <span className="hidden text-sm opacity-75 sm:inline">{frame.siteName}</span>
        </span>
        {actions ? <div className="max-lg:order-last max-lg:w-full lg:ml-auto">{actions}</div> : null}
        <span className="flex items-center gap-x-5 text-sm">
          <span className="opacity-75 max-sm:hidden">{frame.staffName}</span>
          <Link to={frame.admin} className={link}>
            {frame.words.admin}
          </Link>
          <Form method="post" action={frame.signOut} reloadDocument>
            <button type="submit" className={`${link} cursor-pointer`}>
              {frame.words.signOut}
            </button>
          </Form>
        </span>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}

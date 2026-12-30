// "Find a page": go anywhere in the admin by typing a few letters of what
// it's called, or of what's in it. ⌘K or Ctrl K opens it from anywhere, and so
// does its button in the menu. See find.ts for what it knows.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { IconButton, IconSearch, NamedIcon } from "../ui/index.js";
import type { AdminFrameData } from "./data.js";
import { findPages } from "./find-pages.js";
import type { FoundPage } from "./find.js";

const DIALOG = "admin-finder";
/** The most rows at once: past that, another letter is quicker than looking. */
const MOST = 30;
/** How long to wait for the next letter before asking for things by that name. */
const PAUSE_MS = 180;

/** What's found at the finder's address, or null when it can't be reached or answers with something else. */
async function ask(address: string, signal?: AbortSignal): Promise<readonly FoundPage[] | null> {
  try {
    const response = await fetch(address, { headers: { accept: "application/json" }, ...(signal ? { signal } : {}) });
    return response.ok ? ((await response.json()) as { found: readonly FoundPage[] }).found : null;
  } catch {
    return null;
  }
}

function openFinder() {
  const dialog = document.getElementById(DIALOG);
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
}

/** The same on a phone, in the bar at the top. */
export function FinderIcon({ label }: { readonly label: string }) {
  return (
    <IconButton aria-label={label} onClick={openFinder}>
      <IconSearch className="size-5.5" />
    </IconButton>
  );
}

/** The button in the menu, with the keys that do the same. */
export function FinderButton({ label }: { readonly label: string }) {
  // Which keys to show depends on the computer, so it's only known once the page is running.
  const [keys, setKeys] = useState("");
  useEffect(() => setKeys(/mac|iphone|ipad/i.test(navigator.platform) ? "⌘K" : "Ctrl K"), []);
  return (
    <button
      type="button"
      onClick={openFinder}
      className="flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[min(var(--radius-control),0.625rem)] border border-ink-foreground/20 px-3 text-left text-[0.9375rem] text-ink-foreground/75 transition-colors hover:border-ink-foreground/40 hover:text-ink-foreground"
    >
      <IconSearch className="size-4.5 shrink-0" />
      <span className="flex-1">{label}</span>
      <kbd className="text-xs text-ink-foreground/55 [font-family:inherit]">{keys}</kbd>
    </button>
  );
}

export function Finder({ frame }: { readonly frame: AdminFrameData }) {
  const { words, groups } = frame;
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const id = useId();
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  // The menu is here already. The rest is asked for when it opens, and things by their name as they're typed.
  const menu = useMemo(() => groups.flatMap((group) => group.links.map((link): FoundPage => ({ kind: "menu", href: link.href, label: link.label, place: group.label, note: link.description, icon: link.icon, also: "" }))), [groups]);
  const [pages, setPages] = useState<readonly FoundPage[] | null>(null);
  const asked = useRef(false);
  const [things, setThings] = useState<readonly FoundPage[]>([]);
  const found = useMemo(() => {
    const seen = new Set<string>();
    return findPages([...(pages ?? menu), ...(typed.trim() ? things : [])], typed)
      .filter(({ href, label }) => !seen.has(`${href} ${label}`) && seen.add(`${href} ${label}`))
      .slice(0, MOST);
  }, [pages, menu, things, typed]);
  const active = Math.min(at, found.length - 1);
  useEffect(() => {
    if (typed.trim().length < 2) return;
    const waiting = new AbortController();
    const timer = window.setTimeout(async () => {
      const answer = await ask(`${frame.find}?q=${encodeURIComponent(typed.trim())}`, waiting.signal);
      if (answer) setThings(answer);
    }, PAUSE_MS);
    return () => {
      window.clearTimeout(timer);
      waiting.abort();
    };
  }, [typed, frame.find]);

  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openFinder();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  // The chosen row stays in view while the arrow keys move along.
  useEffect(() => {
    dialog.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, typed]);

  const go = (link: FoundPage | undefined) => {
    if (!link) return;
    dialog.current?.close();
    void navigate(link.href);
  };
  const press = (event: KeyboardEvent) => {
    const to = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: found.length - 1 }[event.key];
    if (event.key === "Enter") {
      event.preventDefault();
      go(found[active]);
    } else if (to !== undefined && !(typed && (event.key === "Home" || event.key === "End"))) {
      event.preventDefault();
      setAt((to + found.length) % Math.max(1, found.length));
    }
  };

  return (
    <dialog
      ref={dialog}
      id={DIALOG}
      aria-label={words.find}
      onFocus={() => {
        // Each time it opens, because a feature may have been switched on since.
        if (asked.current) return;
        asked.current = true;
        void ask(frame.find).then(setPages);
      }}
      onClose={() => {
        asked.current = false;
        setTyped("");
        setAt(0);
        setPages(null);
        setThings([]);
      }}
      // A press beside the panel closes it: the panel itself fills the dialog.
      onClick={(event) => (event.target === dialog.current ? dialog.current.close() : null)}
      className="tueely-dialog mx-auto mb-auto mt-[12dvh] w-[min(36rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-[min(var(--radius-card),1rem)] bg-card p-0 text-foreground shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-border px-5">
        <IconSearch className="size-5 shrink-0 text-muted-foreground" />
        <input
          type="text"
          role="combobox"
          aria-label={words.find}
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={found[active] ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder={words.find}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setAt(0);
          }}
          onKeyDown={press}
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>
      {found.length > 0 ? (
        <ul id={`${id}-list`} role="listbox" aria-label={words.find} className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
          {found.map((link, index) => (
            <li
              key={`${link.href} ${link.label}`}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              onClick={() => go(link)}
              onPointerMove={() => setAt(index)}
              className={`flex cursor-pointer items-center gap-3.5 rounded-[min(var(--radius-control),0.625rem)] px-3 py-2.5 ${index === active ? "bg-primary text-primary-foreground" : ""}`}
            >
              {link.icon ? <NamedIcon name={link.icon} className="size-5 shrink-0" /> : null}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{link.label}</span>
                {typed.trim() && link.note ? <span className={`block truncate text-sm max-sm:hidden ${index === active ? "opacity-85" : "text-muted-foreground"}`}>{link.note}</span> : null}
                {/* A phone has no room beside a long name. */}
                {typed.trim() ? <span className={`block truncate text-sm sm:hidden ${index === active ? "opacity-85" : "text-muted-foreground"}`}>{link.place}</span> : null}
              </span>
              <span className={`max-w-[45%] shrink-0 truncate text-sm ${typed.trim() ? "max-sm:hidden" : ""} ${index === active ? "" : "text-muted-foreground"}`}>{link.place}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p id={`${id}-list`} className="px-5 py-8 text-center text-[0.9375rem] text-muted-foreground">
          {words.findNone}
        </p>
      )}
    </dialog>
  );
}

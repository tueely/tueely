// Go to any admin page by typing a few letters of its name. ⌘K or Ctrl K
// opens it from anywhere, and so does its button in the menu.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { searchable } from "../core/index.js";
import { IconSearch, NamedIcon } from "../ui/index.js";
import type { AdminFrameData, AdminLink } from "./data.js";

const DIALOG = "admin-finder";

/** The pages whose name, group or description has every word typed. Names that start with it come first. */
export function findPages(links: readonly (AdminLink & { readonly groupLabel: string })[], typed: string) {
  const words = searchable(typed).split(/\s+/).filter(Boolean);
  const start = words.join(" ");
  const rank = (label: string) => (searchable(label).startsWith(start) ? 0 : searchable(label).includes(start) ? 1 : 2);
  return links
    .filter((link) => {
      const text = searchable(`${link.label} ${link.groupLabel} ${link.description ?? ""}`);
      return words.every((word) => text.includes(word));
    })
    .map((link, index) => ({ link, index }))
    .sort((a, b) => (start ? rank(a.link.label) - rank(b.link.label) : 0) || a.index - b.index)
    .map(({ link }) => link);
}

function openFinder() {
  const dialog = document.getElementById(DIALOG);
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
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
  const found = findPages(
    groups.flatMap((group) => group.links.map((link) => ({ ...link, groupLabel: group.label }))),
    typed,
  );
  const active = Math.min(at, found.length - 1);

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

  const go = (link: AdminLink | undefined) => {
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
      onClose={() => {
        setTyped("");
        setAt(0);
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
              key={link.href}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              onClick={() => go(link)}
              onPointerMove={() => setAt(index)}
              className={`flex cursor-pointer items-center gap-3.5 rounded-[min(var(--radius-control),0.625rem)] px-3 py-2.5 ${index === active ? "bg-primary text-primary-foreground" : ""}`}
            >
              {link.icon ? <NamedIcon name={link.icon} className="size-5 shrink-0" /> : null}
              <span className="min-w-0 flex-1 truncate font-medium">{link.label}</span>
              <span className={`shrink-0 text-sm ${index === active ? "" : "text-muted-foreground"}`}>{link.groupLabel}</span>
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

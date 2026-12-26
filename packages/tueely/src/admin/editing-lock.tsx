// Around everything that changes something only one person should change at a
// time: a post, a page, a form. Whoever opens it second sees who has it, can
// read it, and can take over. When the first one is done the page opens
// again by itself, as they left it. The page's action checks it once more
// with editingProblem.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Editing } from "../server/index.js";
import { Button, IconLock, IconWarning } from "../ui/index.js";
import { LockedProvider } from "./locked.js";
import { fillWords, useAdminFrame, useAdminWords } from "./parts.js";

export interface EditingLockProps {
  /** From editing("blog.post", id) in the loader. Null while it's new: nobody else can have it open. */
  readonly editing: Editing | null;
  /** The id of the form that saves it. */
  readonly form: string;
  /** The form, and any fields and buttons outside it. */
  readonly children: ReactNode;
}

/** "theirs" is someone else's since before this page opened, "taken" was this page's until they took it. `isYou` when it's the same person in another tab. */
type Lock = { readonly state: "mine" } | { readonly state: "theirs" | "taken"; readonly name: string; readonly isYou: boolean };
type Holder = { readonly name: string; readonly isYou: boolean };

const EVERY_MS = 30_000;
/** Keeps this page's own name over the reload that follows taking over. */
const KEPT = "tueely-editing-tab";
/** The name this tab had on the page it left last. What that page said may arrive after what this one says. */
const LEFT = "tueely-editing-left";

export function EditingLock({ editing, form, children }: EditingLockProps) {
  const what = editing?.what;
  const word = useAdminWords();
  const address = useAdminFrame()?.editing;
  // A name for this one opening of the page. Made in the browser, so the server draws none.
  const [tab, setTab] = useState("");
  const [lock, setLock] = useState<Lock>({ state: "mine" });
  const named = useRef("");
  const left = useRef("");
  const had = useRef(false);
  const waited = useRef(false);
  const reloading = useRef(false);

  useEffect(() => {
    // Only once: while a site is being built React starts everything twice, and the second time nothing's kept.
    if (!named.current) {
      let kept: string | null = null;
      try {
        kept = sessionStorage.getItem(KEPT);
        sessionStorage.removeItem(KEPT);
        left.current = sessionStorage.getItem(LEFT) ?? "";
        sessionStorage.removeItem(LEFT);
      } catch {
        // No storage: a new name does as well.
      }
      named.current = kept ?? newTab();
    }
    setTab(named.current);
  }, []);

  const tell = async (intent: "hold" | "take" | "leave"): Promise<Holder | null | undefined> => {
    if (!address || !what || !tab) return undefined;
    try {
      const response = await fetch(address, { method: "POST", body: new URLSearchParams({ intent, what, tab, left: left.current }) });
      if (!response.ok) return undefined;
      left.current = "";
      return ((await response.json()) as { holder: Holder | null }).holder;
    } catch {
      // No connection: the next try may have one, and saving checks again.
      return undefined;
    }
  };

  /** Opens the page again as it is now, still held by this tab. */
  const startOver = () => {
    try {
      sessionStorage.setItem(KEPT, tab);
      reloading.current = true;
    } catch {
      // It opens under a new name, and holds it again.
    }
    window.location.reload();
  };

  useEffect(() => {
    if (!address || !what || !tab) return;
    had.current = false;
    waited.current = false;
    const renew = () =>
      void tell("hold").then((holder) => {
        if (holder === undefined) return;
        if (!holder) {
          // It was theirs until now, and what they saved isn't in these boxes yet.
          if (waited.current) return startOver();
          had.current = true;
          setLock({ state: "mine" });
          return;
        }
        waited.current = !had.current;
        setLock({ state: had.current ? "taken" : "theirs", ...holder });
      });
    renew();
    const timer = window.setInterval(renew, EVERY_MS);
    const seen = () => {
      if (document.visibilityState === "visible") renew();
    };
    const leave = () => {
      if (reloading.current) return;
      navigator.sendBeacon(address, new URLSearchParams({ intent: "leave", what, tab }));
      try {
        sessionStorage.setItem(LEFT, tab);
      } catch {
        // No storage: the next page waits until this one's hold runs out, at worst.
      }
    };
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("pagehide", leave);
      leave();
    };
    // `tell` and `startOver` only change with these.
  }, [address, what, tab]);

  const take = async () => {
    if ((await tell("take")) !== null) return;
    if (lock.state === "taken") {
      setLock({ state: "mine" });
      return;
    }
    // They may have saved since this page opened.
    startOver();
  };

  return (
    <>
      {lock.state !== "mine" ? (
        <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[min(var(--radius-card),1rem)] bg-ink px-5 py-4 text-ink-foreground">
          {lock.state === "theirs" ? <IconLock className="size-5 shrink-0" /> : <IconWarning className="size-5 shrink-0" />}
          <p className="min-w-0 flex-1 basis-64 text-[0.9375rem] leading-relaxed">{lock.isYou ? word(`core.editing.${lock.state}You`) : fillWords(word(`core.editing.${lock.state}`), { name: lock.name })}</p>
          <Button type="button" tone="outline" size="sm" onClick={() => void take()}>
            {word("core.editing.take")}
          </Button>
        </div>
      ) : null}
      {/* Off, a fieldset turns off everything in it. Someone it was taken from keeps what they typed, to copy. */}
      <fieldset disabled={lock.state === "theirs"} className="contents">
        <input type="hidden" form={form} name="editingTab" value={tab} />
        <input type="hidden" form={form} name="editingSeen" value={editing?.seen ?? ""} />
        <LockedProvider value={lock.state === "theirs"}>{children}</LockedProvider>
      </fieldset>
    </>
  );
}

/** crypto.randomUUID is only there on https and localhost. */
function newTab(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

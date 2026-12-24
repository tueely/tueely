// The categories along the top of the catalog's page. They stay in view
// while the list scrolls, and mark the one being read.
import { useEffect, useRef, useState } from "react";
import { glide } from "../../ui/index.js";

export interface SectionTab {
  /** The section's id on the page. */
  readonly id: string;
  readonly label: string;
}

export function SectionTabs({ label, tabs }: { readonly label: string; readonly tabs: readonly SectionTab[] }) {
  const [current, setCurrent] = useState(tabs[0]?.id);
  const row = useRef<HTMLUListElement>(null);
  const ids = tabs.map((tab) => tab.id).join(" ");

  useEffect(() => {
    const sections = ids.split(" ").flatMap((id) => document.getElementById(id) ?? []);
    // The section crossing a line a third of the way down the window is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        const reading = entries.find((entry) => entry.isIntersecting);
        if (reading) return setCurrent(reading.target.id);
        // Back above the list, nothing crosses the line: the first section is next.
        const first = sections[0];
        if (first && first.getBoundingClientRect().top > window.innerHeight / 3) setCurrent(first.id);
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [ids]);

  // Keep the marked tab in view, without moving the page.
  useEffect(() => {
    const list = row.current;
    const tab = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && tab) list.scrollTo({ left: tab.offsetLeft - list.clientWidth / 2 + tab.clientWidth / 2, behavior: glide() });
  }, [current]);

  return (
    <nav aria-label={label} data-section-tabs="" className="sticky top-[var(--header-height,0px)] z-20 border-y border-border bg-background/95 backdrop-blur-sm">
      <ul ref={row} className="site-width relative flex gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
        {tabs.map((tab) => (
          <li key={tab.id} className="shrink-0 first:-ml-3.5">
            <a
              href={`#${tab.id}`}
              aria-current={current === tab.id ? "true" : undefined}
              className={`type-label block rounded-control px-3.5 py-2 text-[0.9375rem] transition-colors ${current === tab.id ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              {tab.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

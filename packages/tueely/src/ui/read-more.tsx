// A text that shows how it begins and opens to the rest, so a long one
// among short ones doesn't stretch the page. A short one is whole.
import { useState } from "react";
import { beginningOf } from "../core/index.js";
import { Markdown } from "./markdown.js";

export interface ReadMoreProps {
  /** Markdown. */
  readonly text: string;
  /** About how many characters to begin with. Default 240. */
  readonly limit?: number;
  readonly words: { readonly more: string; readonly less: string };
  readonly className?: string;
}

export function ReadMore({ text, limit = 240, words, className }: ReadMoreProps) {
  const [open, setOpen] = useState(false);
  const start = beginningOf(text, limit);
  if (start === text) return <Markdown text={text} className={className ?? ""} />;
  return (
    <div>
      {/* Both are on the page, so what's folded away can still be found by a search engine. */}
      <div hidden={open}>
        <Markdown text={start} className={className ?? ""} />
      </div>
      <div hidden={!open}>
        <Markdown text={text} className={className ?? ""} />
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="tap-box z-10 mt-2 cursor-pointer text-[0.9375rem] font-semibold underline decoration-[0.08em] underline-offset-4 hover:decoration-2">
        {open ? words.less : words.more}
      </button>
    </div>
  );
}

// What the test site says over every page. Striped like the tape around
// something that isn't finished, so that nobody takes it for the real one.
import { curlyApostrophes } from "../core/index.js";

export interface TestSiteBandProps {
  readonly text: string;
  /** The real site, when there is one. */
  readonly link: { readonly href: string; readonly label: string } | null;
}

export function TestSiteBand({ text, link }: TestSiteBandProps) {
  return (
    <div className="taped text-balance bg-accent px-5 pb-1.5 pt-2 text-center text-sm font-medium leading-snug text-accent-foreground print:hidden">
      {curlyApostrophes(text)}
      {link ? (
        <>
          {" "}
          <a href={link.href} className="font-semibold underline underline-offset-4">
            {link.label}
          </a>
        </>
      ) : null}
    </div>
  );
}

import { describe, expect, it } from "vitest";
import { showAnswer } from "./answer.js";

/** Enough of an element for showAnswer, which writes down where it was taken. */
function element(name: string, log: string[], { hidden = false, inside = {} }: { hidden?: boolean; inside?: Record<string, readonly HTMLElement[]> } = {}): HTMLElement {
  return {
    querySelectorAll: (what: string) => inside[what] ?? [],
    getClientRects: () => (hidden ? [] : [{}]),
    focus: (options: FocusOptions) => log.push(`focus ${name}${options.preventScroll ? "" : ", jumping"}`),
    scrollIntoView: (options: ScrollIntoViewOptions) => log.push(`show ${name} ${options.block}`),
  } as unknown as HTMLElement;
}

const WRONG = '[aria-invalid="true"]';
const NOTICE = '[role="alert"]';

describe("showAnswer", () => {
  it("goes to the first field marked wrong, before the notice about it", () => {
    const log: string[] = [];
    showAnswer(element("form", log, { inside: { [WRONG]: [element("phone", log), element("email", log)], [NOTICE]: [element("notice", log)] } }));
    expect(log).toEqual(["focus phone", "show phone center"]);
  });

  it("passes over a field that isn't showing", () => {
    const log: string[] = [];
    showAnswer(element("form", log, { inside: { [WRONG]: [element("folded away", log, { hidden: true })], [NOTICE]: [element("notice", log)] } }));
    expect(log).toEqual(["focus notice", "show notice center"]);
  });

  it("goes to all of it when nothing is wrong, and only as far as needed", () => {
    const log: string[] = [];
    showAnswer(element("thanks", log));
    expect(log).toEqual(["focus thanks", "show thanks nearest"]);
  });
});

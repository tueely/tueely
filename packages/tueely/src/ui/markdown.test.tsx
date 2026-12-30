// What formatted text looks like once it's drawn. How it's read is in core/markdown.test.ts.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown.js";

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

describe("text in Arabic, Hebrew and the like", () => {
  it("runs from the right, line by line", () => {
    expect(html("## \u0623\u0647\u0644\u0627\n\n\u0645\u0631\u062d\u0628\u0627 \u0628\u0643\u0645\n\nWelcome.\n\n- \u05e9\u05dc\u05d5\u05dd\n- Hello")).toMatch(/<h2 id="[^"]+" dir="auto">.*<\/h2><p dir="auto">.*<\/p><p>Welcome\.<\/p><ul><li dir="auto">.*<\/li><li>Hello<\/li><\/ul>/);
  });

  it("leaves everything else as it was", () => {
    expect(html("## Hello\n\nCaf\u00e9 \u2014 \u201copen\u201d\n\n- One")).not.toContain("dir=");
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Photo } from "./photo.js";

const letter = (name: string) => />([^<]*)<\/span>/.exec(renderToStaticMarkup(<Photo src={null} alt="" name={name} />))?.[1];

describe("a tile without a photo", () => {
  it("has the name's first letter, whatever it's written in", () => {
    expect(["Tiramisù", " écluse", "كتاب", "J. R. Lum"].map(letter)).toEqual(["T", "é", "ك", "J"]);
    expect(letter("")).toBe("");
  });

  it("goes past a title, so that a list of doctors isn't a list of Ds", () => {
    expect(["Dr. Ada Lum", "Prof. Dr. Bo Reyes", "Mrs. Olsen", "Dr."].map(letter)).toEqual(["A", "B", "O", "D"]);
  });
});

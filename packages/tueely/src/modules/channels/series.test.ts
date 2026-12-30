import { describe, expect, it } from "vitest";
import { findSeries, hasWords, nameIn, placeIn, readPlace, seriesKey, seriesOf, splitName } from "./series.js";

const read = (title: string) => {
  const place = readPlace(title);
  return place ? [place.name, place.number, place.part] : null;
};

describe("reading where a recording comes in what it's part of", () => {
  it("reads a number as a word, a figure or in brackets", () => {
    expect(read("The third lesson of Bread at home")).toEqual(["Bread at home", 3, null]);
    expect(read("Third class on bread at home")).toEqual(["bread at home", 3, null]);
    expect(read("The 3rd session from Bread at home")).toEqual(["Bread at home", 3, null]);
    expect(read("Lesson 12 of Bread at home")).toEqual(["Bread at home", 12, null]);
    expect(read("Lesson (12) of Bread at home")).toEqual(["Bread at home", 12, null]);
    expect(read("Lesson (1) How bread rises")).toEqual(["How bread rises", 1, null]);
    expect(read("Bread at home, lesson 12")).toEqual(["Bread at home", 12, null]);
    expect(read("Bread at home (12)")).toEqual(["Bread at home", 12, null]);
    expect(read("Bread at home - 12")).toEqual(["Bread at home", 12, null]);
    expect(read("Bread at home #12")).toEqual(["Bread at home", 12, null]);
    expect(read("The twenty-first lesson of Bread at home")).toEqual(["Bread at home", 21, null]);
    expect(read("The thirtieth lesson of Bread at home")).toEqual(["Bread at home", 30, null]);
  });

  it("reads the last one, and how many there are", () => {
    expect(read("The fourth and last lesson of Bread at home")).toEqual(["Bread at home", 4, null]);
    expect(read("Lesson (28) and last one of Bread at home")).toEqual(["Bread at home", 28, null]);
    expect(read("Bread at home (2 of 3)")).toEqual(["Bread at home", 2, null]);
    expect(read("Bread at home, episode 2/12")).toEqual(["Bread at home", 2, null]);
  });

  it("reads French and Arabic", () => {
    expect(read("La troisième leçon du Pain à la maison")).toEqual(["Pain à la maison", 3, null]);
    expect(read("2e cours sur le pain")).toEqual(["le pain", 2, null]);
    expect(read("Leçon n° 14 de Le pain à la maison")).toEqual(["Le pain à la maison", 14, null]);
    expect(read("الدرس الثالث من الخبز في البيت")).toEqual(["الخبز في البيت", 3, null]);
    expect(read("الدرس الثاني عشر من الخبز في البيت")).toEqual(["الخبز في البيت", 12, null]);
    expect(read("الدرس الحادي والعشرون من الخبز في البيت")).toEqual(["الخبز في البيت", 21, null]);
    expect(read("الدرس الرابع والأخير من الخبز في البيت")).toEqual(["الخبز في البيت", 4, null]);
    expect(read("الدرس (١٣) من الخبز في البيت")).toEqual(["الخبز في البيت", 13, null]);
    expect(read("الخبز في البيت (٧)")).toEqual(["الخبز في البيت", 7, null]);
  });

  it("tells a part from a lesson", () => {
    expect(readPlace("The oven (part 2)")).toMatchObject({ name: "The oven", number: 2, part: null, isPart: true });
    expect(readPlace("The oven, part 2")).toMatchObject({ name: "The oven", number: 2, isPart: true });
    expect(readPlace("The fourth lesson of Bread at home (part 2)")).toMatchObject({ name: "Bread at home", number: 4, part: 2, isPart: false });
    expect(readPlace("Bread at home (3) (part 2)")).toMatchObject({ name: "Bread at home", number: 3, part: 2 });
  });

  it("keeps what comes after its number apart", () => {
    expect(readPlace("Bread at home, lesson 3: Kneading")).toMatchObject({ name: "Bread at home", number: 3, topic: "Kneading" });
  });

  it("leaves a name without a number alone", () => {
    for (const title of ["", "Kneading by hand", "The first loaf", "Lesson 3", "Bread and 12 other things", "Flour in 2026", "Open day (2026)", "A class for everyone", "The last lesson of Bread at home"]) expect(readPlace(title), title).toBeNull();
  });
});

describe("comparing names", () => {
  it("finds the same series whatever comes with its name", () => {
    for (const name of ["Bread at home", "bread at home", "The Bread at Home", "Bread at home - a book by Someone (who bakes)", "Bread at home (for beginners)", "Bread-at-home by Someone"]) expect(seriesKey(name), name).toBe("bread at home");
    expect(seriesKey("Al-‘Ajeen")).toBe(seriesKey("al 'ajeen"));
  });

  it("splits a name from who wrote it", () => {
    expect(splitName("bread at home - a book by Someone")).toEqual({ title: "Bread at home", about: "a book by Someone" });
    expect(splitName("Bread at home by Someone")).toEqual({ title: "Bread at home", about: "by Someone" });
    expect(splitName("Bread at home (for beginners)")).toEqual({ title: "Bread at home", about: "for beginners" });
    expect(splitName("The hearth-baked loaf")).toEqual({ title: "The hearth-baked loaf", about: "" });
  });

  it("finds whole words, in the order they were given", () => {
    expect(hasWords("The third lesson of Bread at home", "bread at home")).toBe(true);
    expect(hasWords("Third lesson: the Bread at Home!", "The bread at home")).toBe(true);
    expect(hasWords("Breaded at home", "bread")).toBe(false);
    expect(hasWords("At home with bread", "bread at home")).toBe(false);
    expect(hasWords("Anything", " … ")).toBe(false);
    expect(hasWords("شَرْحُ الخبز", "شرح")).toBe(true);
  });
});

const named = (...titles: readonly string[]) => titles.map((title, index) => ({ id: String(index + 1), title }));

describe("finding series", () => {
  it("makes one from the second lesson, and from the third part", () => {
    expect(findSeries(named("The first lesson of Bread at home"))).toEqual([]);
    expect(findSeries(named("The first lesson of Bread at home", "Kneading by hand", "Bread at home (2)"))).toEqual([{ key: "bread at home", name: "Bread at home", ids: ["1", "3"] }]);
    expect(findSeries(named("The oven (part 1)", "The oven (part 2)"))).toEqual([]);
    expect(findSeries(named("The oven (part 1)", "The oven (part 2)", "The oven (part 3)"))).toHaveLength(1);
  });

  it("keeps books apart that are named the same way", () => {
    const found = findSeries(named("The first lesson of the explanation of the book: Bread", "The first lesson of the explanation of the book: Soup", "The second lesson of the explanation of the book: Bread", "The second lesson of the explanation of the book: Soup"));
    expect(found.map((series) => [series.key, series.ids])).toEqual([
      ["explanation of the book bread", ["1", "3"]],
      ["explanation of the book soup", ["2", "4"]],
    ]);
  });

  it("finds one whose lessons say what they're about", () => {
    const titles = ["Lesson 1 of Bread at home: Flour", "Lesson 2 of Bread at home: Kneading", "Lesson 3 of Bread at home: The oven"];
    expect(findSeries(named(...titles))).toEqual([{ key: "bread at home", name: "Bread at home", ids: ["1", "2", "3"] }]);
    expect(seriesOf(titles)).toBe("bread at home");
    expect(placeIn(titles[1]!, "bread at home")).toEqual({ number: 2, part: null, topic: "Kneading" });
  });

  it("knows a list with names of its own from a series", () => {
    expect(seriesOf(["Bread at home (1)", "Bread at home (2)", "Questions about bread at home"])).toBe("bread at home");
    expect(seriesOf(["The oven (part 1)", "The oven (part 2)", "Flour", "Salt"])).toBe("");
    expect(seriesOf([])).toBe("");
    expect(placeIn("Flour", "bread at home")).toBeNull();
    expect(placeIn("The oven (part 1)", "bread at home")).toBeNull();
  });
});

describe("the name in what's written with a recording", () => {
  const both = "الدرس الثالث من الخبز في البيت\nThe third lesson of Bread at home";

  it("is the one in the site's own letters", () => {
    expect(nameIn(both, "en-CA")).toEqual({ title: "The third lesson of Bread at home", text: "الدرس الثالث من الخبز في البيت" });
    expect(nameIn(both, "ar")).toEqual({ title: "الدرس الثالث من الخبز في البيت", text: "The third lesson of Bread at home" });
    // Neither is ours: then it's the first.
    expect(nameIn(both, "ja")?.title).toBe("الدرس الثالث من الخبز في البيت");
    expect(nameIn("الدرس الثالث", "en-CA")).toEqual({ title: "الدرس الثالث", text: "" });
  });

  it("is a line of plain words, and goes on after a colon", () => {
    expect(nameIn("**Kneading** by hand\n\nBring an *apron*.", "en-CA")).toEqual({ title: "Kneading by hand", text: "Bring an *apron*." });
    expect(nameIn("A talk on the book:\nBread at home\nWith questions", "en-CA")).toEqual({ title: "A talk on the book: Bread at home", text: "With questions" });
  });

  it("isn't a whole story", () => {
    expect(nameIn("Word ".repeat(60), "en-CA")).toBeNull();
    expect(nameIn(" \n ", "en-CA")).toBeNull();
  });
});

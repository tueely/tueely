import { describe, expect, it } from "vitest";
import { asWritten, isToPassOn, quoteLength, readQuote } from "./quotes.js";

const read = (text: string, title = "") => Object.values(readQuote({ text, title }));

describe("readQuote", () => {
  it("knows who's heard, the words, and where they're from, each on lines of their own", () => {
    expect(read("Nadia said:\n\n“The first loaf is for you.”\n\n\\[The Baker’s Notes, p. 12\\]")).toEqual(["Nadia said:", "“The first loaf is for you.”", "The Baker’s Notes, p. 12"]);
    expect(read("The first loaf is for you.\n\n— Nadia, The Baker’s Notes")).toEqual(["", "The first loaf is for you.", "Nadia, The Baker’s Notes"]);
    expect(read("The first loaf is for you.  \n\\- Nadia")).toEqual(["", "The first loaf is for you.", "Nadia"]);
    expect(read("The first loaf is for you.\n\n— Nadia\n📚 The Baker’s Notes (vol. 2)")).toEqual(["", "The first loaf is for you.", "Nadia\nThe Baker’s Notes (vol. 2)"]);
    expect(read("The first loaf is for you.\n\nSource: The Baker’s Notes")).toEqual(["", "The first loaf is for you.", "Source: The Baker’s Notes"]);
  });

  it("knows them in one paragraph too", () => {
    expect(read("Nadia (who opens on Tuesdays) told us: I heard my teacher saying, “The first loaf is for you.”  \n*\\[The Baker’s Notes\\].*")).toEqual(["Nadia (who opens on Tuesdays) told us: I heard my teacher saying,", "“The first loaf is for you.”", "The Baker’s Notes"]);
    expect(read("Nadia said: “The first loaf is for you.” \\[The Baker’s Notes\\]")).toEqual(["Nadia said:", "“The first loaf is for you.”", "The Baker’s Notes"]);
    expect(read("“The first loaf is for you.” — Nadia")).toEqual(["", "“The first loaf is for you.”", "Nadia"]);
    expect(read('Nadia said, "The first loaf is for you."')).toEqual(["Nadia said,", '"The first loaf is for you."', ""]);
  });

  it("knows a name behind a dash, which Markdown takes for a list", () => {
    expect(read("The first loaf is for you.\n- Nadia")).toEqual(["", "The first loaf is for you.", "Nadia"]);
    expect(read("The first loaf is for you.\n\n- Nadia\n- The Baker’s Notes")).toEqual(["", "The first loaf is for you.", "Nadia\nThe Baker’s Notes"]);
    expect(read("Nadia said:  \nThe first loaf is for you.\n- The Baker’s Notes")).toEqual(["Nadia said:", "The first loaf is for you.", "The Baker’s Notes"]);
    // What's said can be in a list as well.
    expect(read("Nadia said:\n\n- The first loaf is for you.")).toEqual(["Nadia said:", "- The first loaf is for you.", ""]);
    expect(read("Three things:\n- Flour\n- Water\n- Salt")).toEqual(["Three things:", "- Flour\n- Water\n- Salt", ""]);
    expect(read("It takes three things.\n- Flour\n- Water\n- Salt")[2]).toBe("");
  });

  it("knows the words when they stand where a title does", () => {
    expect(read("- Nadia", "“The first loaf is for you.”")).toEqual(["", "“The first loaf is for you.”", "Nadia"]);
    expect(read("\\[The Baker’s Notes\\]", "The first loaf is for you")).toEqual(["", "The first loaf is for you", "The Baker’s Notes"]);
    expect(read("", "The first loaf is *for you*")).toEqual(["", "The first loaf is \\*for you\\*", ""]);
    expect(read("She says so every day.\n\n— Sam", "“The first loaf is for you.”")).toEqual(["", "“The first loaf is for you.”\n\nShe says so every day.", "Sam"]);
    // The same in two languages.
    expect(read("The first loaf is for you.\n\n— Nadia", "الرغيف الأول لك")).toEqual(["", "الرغيف الأول لك\n\nThe first loaf is for you.", "Nadia"]);
  });

  it("is one quote, when somebody marked it as one", () => {
    expect(read("> The first loaf  \n> is for you.\n\nNadia, *The Baker’s Notes*")[1]).toBe("The first loaf  \nis for you.\n\nNadia, *The Baker’s Notes*");
    expect(read("> The first loaf is for you.\n\n— Nadia")).toEqual(["", "The first loaf is for you.", "Nadia"]);
  });

  it("reads them in Arabic", () => {
    expect(read("قالت نادية:\n\n«الرغيف الأول لك»\n\n📚 دفتر الخباز، ص ١٢")).toEqual(["قالت نادية:", "«الرغيف الأول لك»", "دفتر الخباز، ص ١٢"]);
    expect(read("الرغيف الأول لك.\n\nالمصدر: دفتر الخباز")).toEqual(["", "الرغيف الأول لك.", "المصدر: دفتر الخباز"]);
  });

  it("leaves all of it in the words when it isn't sure", () => {
    const plain = "Closed on Monday.\n\nBring your own bag: we're out of boxes.";
    expect(read(plain)).toEqual(["", plain, ""]);
    // Said in the middle of something, it's part of that.
    const story = "She said, “Wait,” and went back in. The door stayed open.";
    expect(read(story)).toEqual(["", story, ""]);
    expect(read("A loaf (or two).")).toEqual(["", "A loaf (or two).", ""]);
    expect(read("(Only on Tuesdays)")).toEqual(["", "(Only on Tuesdays)", ""]);
    expect(read("- Flour\n- Water\n- Salt")[1]).toContain("- Flour");
  });

  it("keeps the words as they were marked up, over as many lines as they had", () => {
    expect(read("Nadia said:\n\nThe **first** loaf  \nis for you.\n\nThe second is for the door.")).toEqual(["Nadia said:", "The **first** loaf  \nis for you.\n\nThe second is for the door.", ""]);
  });

  it("leaves out ornaments, and the channel's own address under it", () => {
    expect(read("🌿🌿🌿\n\nThe first loaf is for you.\n\n━━━━━━━\n[t.me/example](https://t.me/example)")).toEqual(["", "The first loaf is for you.", ""]);
    expect(read("The first loaf is for you.\n\n— Nadia\n\n• • •\n\nMore every day: https://t.me/example\n@example_bread")).toEqual(["", "The first loaf is for you.", "Nadia"]);
    // An address by itself is all there is to show.
    expect(read("https://t.me/example/12")).toEqual(["", "https://t.me/example/12", ""]);
  });

  it("puts what stood over it in bold in front", () => {
    expect(read("The first loaf is for you.", "Tuesday")).toEqual(["Tuesday", "The first loaf is for you.", ""]);
    expect(read("Nadia said:\nThe first loaf is for you.", "Tuesday")).toEqual(["Tuesday\nNadia said:", "The first loaf is for you.", ""]);
  });

  it("weighs the words more than what's around them", () => {
    expect(quoteLength({ lead: "", words: "**Bread** first.", by: "" })).toBe(12);
    expect(quoteLength({ lead: "Nadia said", words: "Bread first.", by: "Her notes." })).toBe(21);
  });
});

describe("one that's typed or pasted", () => {
  it("keeps its lines, and what was bold on WhatsApp", () => {
    expect(asWritten("*Nobody asks the flour.*\r\nWe do,   \nevery morning.\r\n\r\n— Nadia\n")).toBe("**Nobody asks the flour.**  \nWe do,  \nevery morning.\n\n— Nadia");
    expect(readQuote({ text: asWritten("The first loaf\nis for you.\n\n[The Baker's Notes, p. 12]") })).toEqual({ lead: "", words: "The first loaf  \nis for you.", by: "The Baker’s Notes, p. 12" });
  });

  it("is the same when it's saved again", () => {
    const once = asWritten("*One* and *two words*, **three**\nfour * five * six\n2*3*4");
    expect(once).toBe("**One** and **two words**, **three**  \nfour * five * six  \n2*3*4");
    expect(asWritten(once)).toBe(once);
    expect(asWritten("  \n ")).toBe("");
  });
});

describe("what a group sends", () => {
  const passes = (text: string, hasPhoto = false) => isToPassOn({ text }, hasPhoto);
  it("is for the wall when it reads like something to pass on", () => {
    expect(passes("Nadia said: The first loaf is for you.")).toBe(true);
    expect(passes("“The first loaf is for you.”")).toBe(true);
    expect(passes("Go slowly.\n— Nadia")).toBe(true);
    expect(passes("Whoever is first in the morning puts the kettle on for everybody else.")).toBe(true);
    // Who said it can have an address, and still be who said it.
    expect(passes("Go slowly.\n\nSource: https://example.com/notes")).toBe(true);
    expect(passes("", true)).toBe(true);
    expect(isToPassOn({ title: "Nadia said:", text: "The first loaf is for you." }, false)).toBe(true);
  });

  it("isn't when it's thanks, a link, or when to come", () => {
    expect(passes("Thank you all!")).toBe(false);
    expect(passes("")).toBe(false);
    expect(passes("Here is the form for everybody who still wants to come: https://example.com/form")).toBe(false);
    expect(passes("We start tonight at 8:30, so please be there in good time.")).toBe(false);
    expect(passes("The doors open at 6 pm on Friday, and there will be soup for everybody.", true)).toBe(false);
    expect(passes("الدرس اليوم في تمام الساعة الثامنة مساء بإذن الله في القاعة الكبيرة")).toBe(false);
  });
});

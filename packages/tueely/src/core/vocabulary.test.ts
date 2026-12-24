import { describe, expect, it } from "vitest";
import { createTranslator, mergeVocabulary } from "./vocabulary.js";

describe("createTranslator", () => {
  it("fills placeholders and leaves unknown ones alone", () => {
    const t = createTranslator({ "ordering.ready": "Order {number} is ready, {name}" });
    expect(t("ordering.ready", { number: 42 })).toBe("Order 42 is ready, {name}");
  });

  it("lets later layers win", () => {
    const t = createTranslator(mergeVocabulary({ a: "one" }, undefined, { a: "two" }));
    expect(t("a")).toBe("two");
  });
});

describe("words that got another name", () => {
  const ours = { "core.photo.upload": "Choose a photo" };
  const say = (site: Record<string, string>) => createTranslator(mergeVocabulary(ours, site));

  it("shows what a site wrote under the old name", () => {
    expect(say({ "catalog.field.photoUpload": "Choisir une photo" })("core.photo.upload")).toBe("Choisir une photo");
  });

  it("goes by the new name when a site has both", () => {
    expect(say({ "core.photo.upload": "New", "catalog.field.photoUpload": "Old" })("core.photo.upload")).toBe("New");
  });

  it("still answers to the old name, for a page a site wrote", () => {
    expect(say({})("gallery.admin.upload")).toBe("Choose a photo");
    expect(say({ "gallery.admin.upload": "Add one" })("gallery.admin.upload")).toBe("Add one");
  });
});

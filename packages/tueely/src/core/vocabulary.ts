// Avoid hardcoding business vocab. Latest list wins.
import { curlyApostrophes } from "./apostrophes.js";

export type Vocabulary = Readonly<Record<string, string>>;

export type Translate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

/**
 * Words that got another name, old to new. A site or preset that wrote its
 * own under the old name keeps them: they show under the new one. Only for
 * words that still say the same thing: when a photo's words became the same
 * everywhere in the admin, say, not when a button went.
 */
export const RENAMED_WORDS: Vocabulary = {
  "catalog.admin.archived": "catalog.field.archived",
  "catalog.admin.photoSize": "core.photo.size",
  "catalog.admin.photoType": "core.photo.type",
  "catalog.admin.photoUrl": "core.photo.address",
  "catalog.field.photoHint": "core.photo.hint",
  "catalog.field.photoRemove": "core.photo.remove",
  "catalog.field.photoUpload": "core.photo.upload",
  "catalog.field.photoUrl": "core.photo.url",
  "gallery.admin.photoHint": "core.photo.hint",
  "gallery.admin.photoSize": "core.photo.size",
  "gallery.admin.photoType": "core.photo.type",
  "gallery.admin.photoUrl": "core.photo.address",
  "gallery.admin.remove": "core.photo.remove",
  "gallery.admin.upload": "core.photo.upload",
  "gallery.admin.url": "core.photo.url",
};

export function mergeVocabulary(...layers: ReadonlyArray<Vocabulary | undefined>): Vocabulary {
  const merged: Record<string, string> = {};
  for (const layer of layers) {
    if (!layer) continue;
    const renamed: Record<string, string> = {};
    for (const [old, name] of Object.entries(RENAMED_WORDS)) {
      const text = layer[old];
      if (text !== undefined) renamed[name] ??= text;
    }
    // A layer that has the new name too means that one.
    Object.assign(merged, renamed, layer);
  }
  for (const [key, text] of Object.entries(merged)) merged[key] = curlyApostrophes(text);
  return Object.freeze(merged);
}

export function createTranslator(vocabulary: Vocabulary): Translate {
  return (key, values) => {
    const text = vocabulary[key] ?? vocabulary[RENAMED_WORDS[key] ?? ""] ?? key;
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in values ? String(values[name]) : match,
    );
  };
}

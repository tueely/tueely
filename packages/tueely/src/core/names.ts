// What a business calls its things. A text writes "Add [a catalog.item]", and
// one name, ["dish", "dishes"], changes every text that has it.
import { curlyApostrophes } from "./apostrophes.js";
import { mergeVocabulary, type Vocabulary } from "./vocabulary.js";

/** One of it and many, as they're written in the middle of a sentence: ["dish", "dishes"], ["French class", "French classes"]. */
export type Name = readonly [one: string, many: string];

/** Names by the wording key for one: { "catalog.item": ["dish", "dishes"] }. */
export type Names = Readonly<Record<string, Name>>;

/** Some of a site's texts. A name also gives the texts of its own: "catalog.item" is "Dish" and "catalog.items" is "Dishes". */
export interface WordLayer {
  readonly names?: Names | undefined;
  readonly vocabulary?: Vocabulary | undefined;
}

/** The wording key for many: "catalog.items" for "catalog.item", "catalog.categories" for "catalog.category". */
export function manyOf(key: string): string {
  return key.endsWith("y") ? `${key.slice(0, -1)}ies` : `${key}s`;
}

const large = (word: string) => word.charAt(0).toLocaleUpperCase() + word.slice(1);
/** "Dish" as it's written in a sentence. "FAQ" stays. */
const small = (word: string) => (/^\p{Lu}(?!\p{Lu})/u.test(word) ? word.charAt(0).toLocaleLowerCase() + word.slice(1) : word);

/** "a" or "an", by how the word sounds: a dish, an item, an hour, a unit, an FAQ. */
export function articleFor(word: string): "a" | "an" {
  const [first = ""] = word.split(/[\s-]/);
  if (/^\p{Lu}{2,}$/u.test(first)) return /^[AEFHILMNORSX]/.test(first) ? "an" : "a";
  if (/^(hour|honest|honou?r|heir)/i.test(first)) return "an";
  if (/^(uni([^n]|$)|use|usu|uti|ute|eu|ewe|one|once)/i.test(first)) return "a";
  return /^[aeiou]/i.test(first) ? "an" : "a";
}

/** The site's texts: the later of two wins, and every name is filled in. */
export function siteWords(layers: readonly WordLayer[]): Vocabulary {
  const names = new Map<string, string>();
  const given: Vocabulary[] = [];
  for (const { names: own = {}, vocabulary = {} } of layers) {
    const named: Record<string, string> = {};
    for (const [key, [one, many]] of Object.entries(own)) {
      names.set(key, one).set(manyOf(key), many);
      named[key] = large(one);
      named[manyOf(key)] = large(many);
    }
    // A site can also write the name itself as a text: "catalog.item": "Dish".
    for (const key of names.keys()) {
      const text = vocabulary[key];
      if (text !== undefined) names.set(key, small(text));
    }
    given.push(named, vocabulary);
  }
  const texts = Object.entries(mergeVocabulary(...given)).map(([key, text]) => [key, curlyApostrophes(fillNames(text, names))]);
  return Object.freeze(Object.fromEntries(texts) as Record<string, string>);
}

/** Puts the names in one text, with a capital where a sentence starts. */
function fillNames(text: string, names: ReadonlyMap<string, string>): string {
  if (!text.includes("[")) return text;
  return text.replace(/\[(an? )?([a-z][\w-]*\.\w+)\]/g, (written, article: string | undefined, key: string, at: number) => {
    const word = names.get(key);
    if (word === undefined) return written;
    const said = article ? `${articleFor(word)} ${word}` : word;
    return at === 0 || /[.!?]\s+$/.test(text.slice(0, at)) ? large(said) : said;
  });
}

/**
 * The words of a Telegram message as the site's own markdown. Telegram sends
 * plain text and, apart from it, which stretches of it are bold, a link and
 * so on, counted in UTF-16 units, which are JavaScript's own.
 */

/** Only what's read here. */
export interface TextEntity {
  readonly type: string;
  readonly offset: number;
  readonly length: number;
  readonly url?: string;
}

const MARKS: Readonly<Record<string, string>> = { bold: "**", strikethrough: "~~", italic: "_" };
/** What starts a line of a list on a phone, where nobody types a hyphen. */
const BULLET = /^\s*[•◦▪‣●·–—]\uFE0F?\s+(?=\S)/u;
const LIST_LINE = /^\s*(?:[-+*]|\d{1,9}[.)])\s+\S/;

/** Characters the site would read as marks, kept as what was typed. */
export const markdownPlain = (text: string) => text.replace(/[\\`*_[\]]|~~/g, (mark) => `\\${mark.split("").join("\\")}`);

/** A link around words that are markdown already. Only the words when it doesn't go anywhere a link may go. */
export function telegramLink(words: string, address: string): string {
  if (!/^(https?:\/\/|mailto:|tel:)\S/i.test(address)) return words;
  // A bracket in the address would end the link.
  return `[${words}](${address.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20")})`;
}

/** A stretch of one line, with what's in it nested the way it is there. */
function drawn(text: string, from: number, to: number, entities: readonly TextEntity[]): string {
  let out = "";
  let at = from;
  const inside = entities.filter((entity) => entity.offset < to && entity.offset + entity.length > from);
  for (let index = 0; index < inside.length; index++) {
    const entity = inside[index]!;
    // Marks around spaces aren't marks: "** so **" is what it says.
    let start = Math.max(from, entity.offset);
    let end = Math.min(to, entity.offset + entity.length);
    while (start < end && /\s/.test(text[start]!)) start++;
    while (end > start && /\s/.test(text[end - 1]!)) end--;
    if (start < at || start === end) continue;
    out += markdownPlain(text.slice(at, start));
    const within = inside.slice(index + 1).filter((other) => other.offset >= entity.offset && other.offset + other.length <= entity.offset + entity.length);
    out += marked(text, start, end, entity, within);
    at = end;
  }
  return out + markdownPlain(text.slice(at, to));
}

function marked(text: string, start: number, end: number, entity: TextEntity, within: readonly TextEntity[]): string {
  const said = text.slice(start, end);
  const inner = () => drawn(text, start, end, within);
  switch (entity.type) {
    case "url": {
      // The site makes a link of a whole address by itself, and shows it without the front.
      if (/^https?:\/\//i.test(said)) return said;
      return telegramLink(markdownPlain(said), `https://${said}`);
    }
    case "text_link":
      return telegramLink(inner(), entity.url ?? "");
    case "mention":
      return telegramLink(markdownPlain(said), `https://t.me/${said.slice(1)}`);
    case "email":
      return telegramLink(markdownPlain(said), `mailto:${said}`);
    case "phone_number":
      return telegramLink(markdownPlain(said), `tel:${said.replace(/[^+\d]/g, "")}`);
    case "code":
      return said.includes("`") ? markdownPlain(said) : `\`${said}\``;
    case "italic": {
      // An underscore inside a word is only an underscore.
      const touches = /[\p{L}\p{N}]$/u.test(text.slice(0, start)) || /^[\p{L}\p{N}]/u.test(text.slice(end));
      const mark = touches ? "*" : "_";
      return `${mark}${inner()}${mark}`;
    }
    case "bold":
    case "strikethrough": {
      const mark = MARKS[entity.type]!;
      return `${mark}${inner()}${mark}`;
    }
    default:
      return inner();
  }
}

/** The text in markdown, line for line as it was sent. */
export function telegramMarkdown(text: string, entities: readonly TextEntity[] = []): string {
  const sorted = [...entities].sort((a, b) => a.offset - b.offset || b.length - a.length);
  const covers = (type: RegExp, from: number, to: number) => sorted.some((entity) => type.test(entity.type) && entity.offset < Math.max(to, from + 1) && entity.offset + entity.length > from);
  const lines: { readonly text: string; readonly kind: "empty" | "code" | "quote" | "list" | "words" }[] = [];
  let from = 0;
  for (const line of text.split("\n")) {
    const to = from + line.length;
    if (covers(/^pre$/, from, to)) lines.push({ text: line, kind: "code" });
    else if (!line.trim()) lines.push({ text: "", kind: "empty" });
    else {
      const bullet = BULLET.exec(line)?.[0].length ?? 0;
      const words = drawn(text, from + bullet, to, sorted);
      const said = bullet > 0 ? `- ${words.trim()}` : words.trim();
      // A heading's mark at the start of a line means nothing on Telegram.
      const own = said.replace(/^(#{1,6}\s|>)/, "\\$1");
      lines.push(covers(/blockquote$/, from, to) ? { text: `> ${own}`, kind: "quote" } : { text: own, kind: LIST_LINE.test(own) ? "list" : "words" });
    }
    from = to + 1;
  }
  let out = "";
  lines.forEach((line, index) => {
    const before = lines[index - 1];
    if (line.kind === "code" && before?.kind !== "code") out += `${before && before.kind !== "empty" ? "\n" : ""}\`\`\`\n`;
    if (line.kind !== "code" && before?.kind === "code") out += "```\n";
    // What comes after a list or a quote would otherwise be read as more of it.
    if (before && before.kind !== line.kind && ["list", "quote"].includes(before.kind) && line.kind !== "empty") out += "\n";
    const next = lines[index + 1];
    const goesOn = next?.kind === line.kind && (line.kind === "words" || line.kind === "quote");
    out += `${line.text}${goesOn ? "  " : ""}\n`;
  });
  if (lines.at(-1)?.kind === "code") out += "```\n";
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/** The hashtags in a text, as they were written the first time: "#Rye_bread@example" is "Rye bread". */
export function hashtags(text: string, entities: readonly TextEntity[] = []): string[] {
  const found = new Map<string, string>();
  for (const entity of entities) {
    if (entity.type !== "hashtag") continue;
    const tag = text
      .slice(entity.offset, entity.offset + entity.length)
      .replace(/^#/, "")
      .replace(/@.*$/, "")
      .replace(/_+/g, " ")
      .replace(/\|/g, "")
      .trim();
    if (tag && !found.has(tag.toLowerCase())) found.set(tag.toLowerCase(), tag);
  }
  return [...found.values()].slice(0, 12);
}

/** The end of a sentence, a line or a list of emoji: a hashtag after it isn't part of what's said. */
const SAID = /[.!?…:;)\]"'”’»\n]$|\p{Extended_Pictographic}\uFE0F?$/u;

/**
 * A text without the hashtags at its end: the site shows those apart, as
 * links to everything with the same one. One that's in a sentence stays.
 */
export function withoutTagLines(text: string, entities: readonly TextEntity[] = []): { readonly text: string; readonly entities: readonly TextEntity[] } {
  let end = text.trimEnd().length;
  for (;;) {
    const from = text.lastIndexOf("\n", end - 1) + 1;
    const line = text.slice(from, end);
    const tags = entities.filter((entity) => entity.type === "hashtag" && entity.offset >= from && entity.offset + entity.length <= end);
    const left = tags.reduceRight((rest, tag) => rest.slice(0, tag.offset - from) + rest.slice(tag.offset - from + tag.length), line);
    if (tags.length === 0 || left.trim()) break;
    end = text.slice(0, from).trimEnd().length;
    if (end === 0) break;
  }
  for (let at = end; ; ) {
    const tag = entities.find((entity) => entity.type === "hashtag" && entity.offset > 0 && entity.offset + entity.length === at);
    if (!tag) break;
    at = text.slice(0, tag.offset).trimEnd().length;
    if (SAID.test(text.slice(0, at))) end = at;
  }
  return { text: text.slice(0, end), entities: entities.filter((entity) => entity.offset < end) };
}

/**
 * Markdown, for text the owner and writers type: posts, pages, job
 * descriptions. Only what a small site needs: headings, bold, italics,
 * links, photos, lists, quotes, tables, code and lines.
 *
 * It's read into plain data that <Markdown> in tueely/ui draws, never into
 * HTML from the text. HTML typed in a post shows as the characters typed,
 * and links only go to web pages, emails and phone numbers, so a writer
 * can't put a script on the site.
 */
import { slugify } from "./slug.js";

export type Inline =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "strong" | "em" | "del"; readonly children: readonly Inline[] }
  | { readonly type: "code"; readonly text: string }
  | { readonly type: "link"; readonly href: string; readonly children: readonly Inline[] }
  | { readonly type: "image"; readonly src: string; readonly alt: string }
  | { readonly type: "break" };

export type Block =
  | { readonly type: "heading"; readonly level: 2 | 3 | 4; readonly id: string; readonly children: readonly Inline[] }
  | { readonly type: "paragraph"; readonly children: readonly Inline[] }
  | { readonly type: "photo"; readonly src: string; readonly alt: string; readonly caption: string }
  | { readonly type: "list"; readonly ordered: boolean; readonly start: number; readonly items: readonly (readonly Block[])[] }
  | { readonly type: "quote"; readonly children: readonly Block[] }
  | { readonly type: "code"; readonly text: string }
  | { readonly type: "table"; readonly head: readonly (readonly Inline[])[]; readonly rows: readonly (readonly (readonly Inline[])[])[] }
  | { readonly type: "rule" };

const MAX_DEPTH = 6;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*$/;
const FENCE = /^ {0,3}(```+|~~~+)/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+)(.*)$/;
const PHOTO = /^!\[([^\]]*)\]\(((?:[^\s()]|\([^\s()]*\))+)(?:[ \t]+"([^"]*)")?\)$/;
/** "[words](address)", or a photo's "![words](address)", with a title in quotes at most. */
const LINK = /(!?)\[((?:[^\][\\]|\\.|\[[^\]]*\])*)\]\(\s*((?:[^\s()]|\([^\s()]*\))+)(?:\s+"[^"]*")?\s*\)/;
const LINK_HERE = new RegExp(`^${LINK.source}`);
const TABLE_LINE = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/** The text as blocks, ready to draw. */
export function parseMarkdown(text: string): Block[] {
  const ids = new Map<string, number>();
  return parseBlocks(text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"), 0, ids);
}

function parseBlocks(lines: readonly string[], depth: number, ids: Map<string, number>): Block[] {
  const blocks: Block[] = [];
  let at = 0;
  while (at < lines.length) {
    const line = lines[at]!;
    if (line.trim() === "") {
      at++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const mark = fence[1]!;
      const code: string[] = [];
      at++;
      while (at < lines.length && !lines[at]!.trimStart().startsWith(mark)) code.push(lines[at++]!);
      at++; // the closing fence, or past the end
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const children = parseInline(heading[2]!, depth);
      // The page's own title is the only first-level heading.
      const level = Math.min(4, Math.max(2, heading[1]!.length)) as 2 | 3 | 4;
      blocks.push({ type: "heading", level, id: uniqueId(slugify(plain(children)) || "part", ids), children });
      at++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      at++;
      continue;
    }

    if (QUOTE.test(line) && depth < MAX_DEPTH) {
      const inner: string[] = [];
      while (at < lines.length && lines[at]!.trim() !== "" && (QUOTE.test(lines[at]!) || !startsBlock(lines[at]!))) inner.push(lines[at++]!.replace(QUOTE, ""));
      blocks.push({ type: "quote", children: parseBlocks(inner, depth + 1, ids) });
      continue;
    }

    const item = ITEM.exec(line);
    if (item && depth < MAX_DEPTH) {
      const [list, next] = parseList(lines, at, depth, ids);
      blocks.push(list);
      at = next;
      continue;
    }

    if (line.includes("|") && at + 1 < lines.length && lines[at + 1]!.includes("-") && TABLE_LINE.test(lines[at + 1]!)) {
      const head = cells(line, depth);
      const rows: Inline[][][] = [];
      at += 2;
      while (at < lines.length && lines[at]!.trim() !== "" && lines[at]!.includes("|")) {
        const row = cells(lines[at++]!, depth);
        rows.push(head.map((_, column) => row[column] ?? []));
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }

    const paragraph: string[] = [];
    while (at < lines.length && lines[at]!.trim() !== "" && (paragraph.length === 0 || !startsBlock(lines[at]!))) paragraph.push(lines[at++]!);
    const photo = paragraph.length === 1 ? PHOTO.exec(paragraph[0]!.trim()) : null;
    const src = photo ? safeImage(photo[2]!) : null;
    if (photo && src) blocks.push({ type: "photo", src, alt: photo[1]!, caption: photo[3] ?? "" });
    else blocks.push({ type: "paragraph", children: parseInline(paragraph.map((text) => text.trimStart()).join("\n"), depth) });
  }
  return blocks;
}

function startsBlock(line: string): boolean {
  return HEADING.test(line) || RULE.test(line) || FENCE.test(line) || QUOTE.test(line) || ITEM.test(line);
}

function parseList(lines: readonly string[], from: number, depth: number, ids: Map<string, number>): [Block, number] {
  const first = ITEM.exec(lines[from]!)!;
  const ordered = /\d/.test(first[2]!);
  const items: Block[][] = [];
  let at = from;
  while (at < lines.length) {
    const match = ITEM.exec(lines[at]!);
    if (!match || /\d/.test(match[2]!) !== ordered || RULE.test(lines[at]!)) break;
    // Lines indented past the marker belong to the item, as do blank lines between them.
    const indent = match[1]!.length + match[2]!.length + 1;
    const inner = [match[4]!];
    at++;
    while (at < lines.length) {
      const line = lines[at]!;
      if (line.trim() === "") {
        const next = lines[at + 1];
        if (next === undefined || next.trim() === "" || next.search(/\S/) < Math.min(indent, 2)) break;
        inner.push("");
      } else if (line.search(/\S/) >= Math.min(indent, 2)) inner.push(line.slice(Math.min(indent, line.search(/\S/))));
      else if (startsBlock(line)) break;
      else inner.push(line);
      at++;
    }
    items.push(parseBlocks(inner, depth + 1, ids));
    // One blank line between items keeps the list going.
    if (at + 1 < lines.length && lines[at]!.trim() === "" && ITEM.test(lines[at + 1]!) && /\d/.test(ITEM.exec(lines[at + 1]!)![2]!) === ordered) at++;
  }
  return [{ type: "list", ordered, start: ordered ? Number.parseInt(first[2]!, 10) : 1, items }, at];
}

function cells(line: string, depth: number): Inline[][] {
  return line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => parseInline(cell.trim().replace(/\\\|/g, "|"), depth));
}

/** One paragraph's text: bold, italics, links and so on. */
export function parseInline(text: string, depth = 0): Inline[] {
  const found: Inline[] = [];
  let plainText = "";
  const add = (part: Inline) => {
    if (plainText) found.push({ type: "text", text: plainText });
    plainText = "";
    found.push(part);
  };
  let at = 0;
  while (at < text.length) {
    const char = text[at]!;
    const rest = text.slice(at);

    if (char === "\\" && /^\\[\\`*_{}[\]()#+\-.!|~>]/.test(rest)) {
      plainText += text[at + 1];
      at += 2;
      continue;
    }
    if (char === "\n") {
      // Two spaces or a backslash before the line's end start a new line; otherwise it's a space.
      if (/( {2,}|\\)$/.test(plainText)) {
        plainText = plainText.replace(/( {2,}|\\)$/, "");
        add({ type: "break" });
      } else plainText = `${plainText.trimEnd()} `;
      at++;
      continue;
    }
    if (char === "`") {
      const code = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest);
      if (code) {
        add({ type: "code", text: code[2]!.replace(/\n/g, " ").trim() });
        at += code[0].length;
        continue;
      }
    }
    if (depth < MAX_DEPTH) {
      if (char === "!" || char === "[") {
        const link = LINK_HERE.exec(rest);
        if (link) {
          const src = link[1] ? safeImage(link[3]!) : null;
          const href = link[1] ? null : safeLink(link[3]!);
          if (src) add({ type: "image", src, alt: link[2]! });
          else if (href) add({ type: "link", href, children: parseInline(link[2]!, depth + 1) });
          else plainText += link[2];
          at += link[0].length;
          continue;
        }
      }
      if (char === "*" || char === "_" || char === "~") {
        const wrapped = emphasis(text, at);
        if (wrapped) {
          add({ type: wrapped.type, children: parseInline(wrapped.inner, depth + 1) });
          at += wrapped.length;
          continue;
        }
      }
      if (char === "h" && /^https?:\/\//.test(rest) && !/\w$/.test(plainText)) {
        const url = /^https?:\/\/[^\s<>"]+/.exec(rest)![0].replace(/[.,;:!?'")\]]+$/, "");
        const href = safeLink(url);
        if (href) {
          add({ type: "link", href, children: [{ type: "text", text: url.replace(/^https?:\/\//, "").replace(/\/$/, "") }] });
          at += url.length;
          continue;
        }
      }
    }
    plainText += char;
    at++;
  }
  if (plainText) found.push({ type: "text", text: plainText });
  return found;
}

function emphasis(text: string, at: number): { type: "strong" | "em" | "del"; inner: string; length: number } | null {
  const char = text[at]!;
  const mark = text.startsWith(char + char, at) ? char + char : char;
  if (char === "~" && mark.length < 2) return null;
  const start = at + mark.length;
  if (start >= text.length || /\s/.test(text[start]!)) return null;
  // snake_case and 2_000 aren't italics.
  if (char === "_" && at > 0 && /[\p{L}\p{N}]/u.test(text[at - 1]!)) return null;
  for (let end = text.indexOf(mark, start + 1); end !== -1; end = text.indexOf(mark, end + 1)) {
    if (text[end - 1] === "\\" || /\s/.test(text[end - 1]!)) continue;
    const after = text[end + mark.length];
    if (mark.length === 1 && (after === char || text[end - 1] === char)) continue;
    if (char === "_" && after !== undefined && /[\p{L}\p{N}]/u.test(after)) continue;
    return { type: char === "~" ? "del" : mark.length === 2 ? "strong" : "em", inner: text.slice(start, end), length: end + mark.length - at };
  }
  return null;
}

/** An address a link may go to, or null: a page on this site, a web page, an email or a phone number. */
export function safeLink(url: string): string | null {
  if (/^(\/(?![/\\])|#)[^\s]*$/.test(url)) return url;
  if (/^(mailto:[^\s]+|tel:[+\d().\- ]+)$/i.test(url)) return url;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** An address a photo may come from, or null: a file on this site or one served over https. */
export function safeImage(url: string): string | null {
  if (/^\/(?![/\\])\S*$/.test(url)) return url;
  return /^https:\/\/[^\s"'<>]+$/.test(url) ? url : null;
}

/** The text without its links to some addresses, whose words stay: "book ahead" for "[book ahead](/reservations)". */
export function withoutLinks(text: string, goes: (href: string) => boolean): string {
  return text.replace(new RegExp(LINK, "g"), (link, photo: string, words: string, href: string) => (!photo && goes(href) ? words : link));
}

/** The words only, for descriptions, search and reading time. */
export function markdownText(text: string): string {
  return blockText(parseMarkdown(text)).replace(/\s+/g, " ").trim();
}

function blockText(blocks: readonly Block[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
        case "paragraph":
          return plain(block.children);
        case "quote":
          return blockText(block.children);
        case "list":
          return block.items.map(blockText).join(" ");
        case "table":
          return [block.head, ...block.rows].map((row) => row.map(plain).join(" ")).join(" ");
        case "photo":
          return block.caption;
        default:
          return "";
      }
    })
    .join(" ");
}

function plain(parts: readonly Inline[]): string {
  return parts.map((part) => (part.type === "text" || part.type === "code" ? part.text : part.type === "break" ? " " : part.type === "image" ? "" : plain(part.children))).join("");
}

/** The first sentence or so, cut at a word: for cards and search results. */
export function excerptOf(text: string, maxLength = 180): string {
  const words = markdownText(text);
  if (words.length <= maxLength) return words;
  const cut = words.slice(0, maxLength + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), maxLength * 0.6)).replace(/[\s,;:.]+$/, "")}…`;
}

/** Minutes to read it, at 220 words a minute. Never less than one. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(markdownText(text).split(" ").length / 220));
}

/** The text as HTML, for feeds, which can't run the site's components. `origin` makes the site's own addresses whole. */
export function markdownHtml(text: string, origin: string): string {
  const url = (address: string) => escape(address.startsWith("/") ? `${origin}${address}` : address);
  const inline = (parts: readonly Inline[]): string =>
    parts
      .map((part) => {
        switch (part.type) {
          case "text":
            return escape(part.text);
          case "code":
            return `<code>${escape(part.text)}</code>`;
          case "break":
            return "<br />";
          case "image":
            return `<img src="${url(part.src)}" alt="${escape(part.alt)}" />`;
          case "link":
            return `<a href="${url(part.href)}">${inline(part.children)}</a>`;
          default:
            return `<${part.type}>${inline(part.children)}</${part.type}>`;
        }
      })
      .join("");
  const block = (part: Block): string => {
    switch (part.type) {
      case "heading":
        return `<h${part.level}>${inline(part.children)}</h${part.level}>`;
      case "paragraph":
        return `<p>${inline(part.children)}</p>`;
      case "photo":
        return `<figure><img src="${url(part.src)}" alt="${escape(part.alt)}" />${part.caption ? `<figcaption>${escape(part.caption)}</figcaption>` : ""}</figure>`;
      case "quote":
        return `<blockquote>${part.children.map(block).join("")}</blockquote>`;
      case "code":
        return `<pre><code>${escape(part.text)}</code></pre>`;
      case "rule":
        return "<hr />";
      case "list": {
        const tag = part.ordered ? "ol" : "ul";
        return `<${tag}>${part.items.map((item) => `<li>${item.map(block).join("")}</li>`).join("")}</${tag}>`;
      }
      case "table":
        return `<table><thead><tr>${part.head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${part.rows
          .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`;
    }
  };
  return parseMarkdown(text).map(block).join("\n");
}

function escape(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function uniqueId(id: string, ids: Map<string, number>): string {
  const seen = ids.get(id) ?? 0;
  ids.set(id, seen + 1);
  return seen === 0 ? id : `${id}-${seen + 1}`;
}

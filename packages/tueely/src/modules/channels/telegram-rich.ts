/**
 * Telegram's long posts, which have headings, lists and photos between the
 * words, as the site's own markdown. What's in them that isn't words, such
 * as a photo, is given apart, in order.
 *
 * https://core.telegram.org/bots/api#richmessage
 */
import { markdownPlain, telegramLink } from "./telegram-text.js";

export type RichText = string | readonly RichText[] | RichPart;
interface RichPart {
  readonly type: string;
  readonly text?: RichText;
  readonly url?: string;
  readonly username?: string;
  readonly email_address?: string;
  readonly phone_number?: string;
  readonly hashtag?: string;
  readonly expression?: string;
  readonly alternative_text?: string;
}

/** Only what's read here. */
export interface RichBlock {
  readonly type: string;
  readonly text?: RichText;
  readonly size?: number;
  readonly items?: readonly { readonly label?: string; readonly value?: number; readonly blocks?: readonly RichBlock[]; readonly has_checkbox?: boolean; readonly is_checked?: boolean }[];
  readonly blocks?: readonly RichBlock[];
  readonly summary?: RichText;
  readonly credit?: RichText;
  readonly caption?: RichText | { readonly text?: RichText };
  readonly cells?: readonly (readonly { readonly text?: RichText }[])[];
  readonly expression?: string;
  readonly location?: { readonly latitude: number; readonly longitude: number };
}

const MEDIA = new Set(["photo", "video", "animation", "audio", "voice_note", "document"]);

export interface RichPost<Block> {
  /** Its first heading, without marks, when it starts with one. */
  readonly title: string;
  readonly text: string;
  /** Its photos, videos, recordings and files. */
  readonly media: readonly Block[];
  readonly tags: readonly string[];
}

export function readRich<Block extends RichBlock>(blocks: readonly Block[]): RichPost<Block> {
  const media: Block[] = [];
  const tags: string[] = [];
  const [first, ...rest] = blocks;
  const title = first?.type === "heading" ? plainText(first.text ?? "").replace(/\s+/g, " ").trim() : "";
  if (title) words(first?.text, tags);
  const text = drawBlocks(title ? rest : blocks, media as RichBlock[], tags);
  return { title, text: text.replace(/\n{3,}/g, "\n\n").trim(), media, tags: [...new Set(tags)] };
}

/** A caption is a text with a credit beside it; anything else is only the text. */
function words(said: RichText | { readonly text?: RichText } | undefined, tags: string[]): string {
  if (said === undefined) return "";
  const text = typeof said === "string" || isList(said) || "type" in said ? said : said.text;
  return text === undefined ? "" : inline(text, tags);
}

function drawBlocks(blocks: readonly RichBlock[], media: RichBlock[], tags: string[]): string {
  return blocks.map((block) => drawBlock(block, media, tags)).filter(Boolean).join("\n\n");
}

const quoted = (text: string) => text.split("\n").map((line) => (line ? `> ${line}` : ">")).join("\n");

function drawBlock(block: RichBlock, media: RichBlock[], tags: string[]): string {
  if (MEDIA.has(block.type)) {
    media.push(block);
    const caption = words(block.caption, tags);
    return caption ? `_${caption.replace(/^_+|_+$/g, "")}_` : "";
  }
  const inner = () => drawBlocks(block.blocks ?? [], media, tags);
  switch (block.type) {
    case "heading":
      return `${(block.size ?? 1) <= 2 ? "##" : "###"} ${words(block.text, tags).replace(/\s*\n\s*/g, " ")}`;
    case "pre":
      return `\`\`\`\n${plainText(block.text ?? "")}\n\`\`\``;
    case "mathematical_expression":
      return block.expression ? `\`${block.expression.replaceAll("`", "'")}\`` : "";
    case "divider":
      return "---";
    case "list":
      return (block.items ?? [])
        .map((item) => {
          const mark = item.value === undefined ? "-" : `${item.value}.`;
          const done = item.has_checkbox ? (item.is_checked ? "☑ " : "☐ ") : "";
          return `${mark} ${done}${drawBlocks(item.blocks ?? [], media, tags).replace(/\n/g, "\n  ")}`;
        })
        .join("\n");
    case "blockquote":
    case "expandable_blockquote":
    case "pullquote": {
      const said = block.type === "pullquote" ? words(block.text, tags) : inner();
      const credit = words(block.credit, tags);
      return quoted(credit ? `${said}\n\n${credit}` : said);
    }
    case "details":
      return `**${words(block.summary, tags)}**\n\n${inner()}`;
    case "collage":
    case "slideshow":
      return [inner(), words(block.caption, tags)].filter(Boolean).join("\n\n");
    case "table":
      return table(block.cells ?? [], tags);
    case "map":
      return block.location ? `[${words(block.caption, tags) || "Google Maps"}](${mapAddress(block.location)})` : "";
    default:
      return words(block.text, tags);
  }
}

function table(rows: NonNullable<RichBlock["cells"]>, tags: string[]): string {
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0) return "";
  const line = (row: (typeof rows)[number]) => `| ${Array.from({ length: width }, (_, at) => words(row[at]?.text, tags).replace(/\s*\n\s*/g, " ").replaceAll("|", "\\|")).join(" | ")} |`;
  const [head = [], ...rest] = rows;
  return [line(head), `|${" --- |".repeat(width)}`, ...rest.map(line)].join("\n");
}

export const mapAddress = ({ latitude, longitude }: { readonly latitude: number; readonly longitude: number }) => `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

/** The words without any marks. */
function plainText(text: RichText): string {
  if (typeof text === "string") return text;
  if (isList(text)) return text.map(plainText).join("");
  return text.expression ?? text.alternative_text ?? plainText(text.text ?? "");
}

const isList = (text: object | string): text is readonly RichText[] => Array.isArray(text);

function inline(text: RichText, tags: string[]): string {
  if (typeof text === "string") return markdownPlain(text);
  if (isList(text)) return text.map((part) => inline(part, tags)).join("");
  const inner = inline(text.text ?? "", tags);
  /** A mark goes right against the words: "bold " would show its stars. */
  const marked = (mark: string) => {
    const [, before = "", said = "", after = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner) ?? [];
    return said ? `${before}${mark}${said}${mark}${after}` : inner;
  };
  switch (text.type) {
    case "bold":
      return marked("**");
    case "italic":
      return marked("_");
    case "strikethrough":
      return marked("~~");
    case "code": {
      const code = plainText(text.text ?? "");
      return code && !code.includes("`") ? `\`${code}\`` : inner;
    }
    case "url":
      return telegramLink(inner, text.url ?? "");
    case "mention":
      return text.username ? telegramLink(inner, `https://t.me/${text.username}`) : inner;
    case "email_address":
      return telegramLink(inner, `mailto:${text.email_address ?? ""}`);
    case "phone_number":
      return telegramLink(inner, `tel:${(text.phone_number ?? "").replace(/[^+\d]/g, "")}`);
    case "hashtag": {
      const tag = (text.hashtag ?? plainText(text.text ?? "")).replace(/^#/, "").replace(/_+/g, " ").trim();
      if (tag) tags.push(tag);
      return inner;
    }
    case "mathematical_expression":
      return text.expression ? `\`${text.expression.replaceAll("`", "'")}\`` : "";
    case "custom_emoji":
      return text.alternative_text ?? "";
    default:
      return inner;
  }
}

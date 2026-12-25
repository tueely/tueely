// Draws text typed as Markdown: posts, pages, descriptions. The reading is
// done in core/markdown.ts, which never lets HTML from the text through.
//
// Photos are shown whole. One that's taller than the window is made to fit
// it, and those typed right under each other sit side by side at the same
// height. On the site's pages each opens larger, and an address on a line of
// its own shows what it leads to, such as a video, when it's one that can.
import { cloneElement, createElement, Fragment, type ReactNode } from "react";
import { aloneLink, inlineText, parseMarkdown, photoSize, readEmbed, type Block, type Inline, type PhotoInText } from "../core/index.js";
import { EmbedBox, useEmbedWords, type EmbedWords } from "./embed.js";
import { photoRows } from "./photo-rows.js";
import { usePageViewer } from "./photo-viewer.js";
import { SiteLink } from "./site-link.js";
import { keepNumbers } from "./unbroken.js";

export interface MarkdownProps {
  readonly text: string;
  readonly className?: string;
}

interface Draw {
  /** `inRow`: beside others, where its place in the row says how big it is. */
  readonly photo: (photo: PhotoInText, inRow: boolean) => ReactNode;
  readonly embeds: EmbedWords | null;
}

export function Markdown({ text, className }: MarkdownProps) {
  const viewer = usePageViewer();
  const embeds = useEmbedWords();
  const blocks = parseMarkdown(text);
  const photos = photosIn(blocks);
  const drawPhoto: Draw["photo"] = (photo, inRow) => {
    const size = photoSize(photo.src);
    // As wide as there's room for, but never blown up, nor taller than the window.
    const fit = size && !inRow ? { style: { maxWidth: `min(${size.width}px, calc(min(44rem, 85svh) * ${round(size.width / size.height)}))` } } : {};
    const image = <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" {...size} />;
    // A small picture has nothing more to show.
    if (!viewer || (size && Math.max(size.width, size.height) < 500)) return cloneElement(image, fit);
    const says = photo.alt || photo.caption;
    return (
      <button type="button" aria-label={says ? `${viewer.label}: ${says}` : viewer.label} onClick={() => viewer.open(photos, photos.indexOf(photo))} {...fit}>
        {image}
      </button>
    );
  };
  return <div className={`prose-text ${className ?? ""}`}>{blocks.map((block, index) => drawBlock(block, index, { photo: drawPhoto, embeds }))}</div>;
}

/** Every photo of the text in order, also those in its lists and quotes. */
function photosIn(blocks: readonly Block[]): PhotoInText[] {
  return blocks.flatMap((block) => (block.type === "photos" ? block.photos : block.type === "quote" ? photosIn(block.children) : block.type === "list" ? block.items.flatMap(photosIn) : []));
}

/** Its width for its height, for a row. A photo that doesn't say is cut to this. */
const shapeOf = (photo: PhotoInText) => {
  const size = photoSize(photo.src);
  return size ? round(Math.min(4, Math.max(0.4, size.width / size.height))) : 1.5;
};
const round = (number: number) => Math.round(number * 1000) / 1000;

const FROM_THE_RIGHT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
/** For Arabic, Hebrew and the like: a line that starts in one of them runs from the right, whatever's around it. */
const way = (parts: readonly Inline[]) => (FROM_THE_RIGHT.test(inlineText(parts)) ? { dir: "auto" as const } : {});

function drawBlock(block: Block, index: number, draw: Draw): ReactNode {
  switch (block.type) {
    case "heading":
      return createElement(`h${block.level}`, { key: index, id: block.id, ...way(block.children) }, drawInline(block.children));
    case "paragraph": {
      const alone = draw.embeds ? aloneLink(block) : null;
      const embed = alone ? readEmbed(alone) : null;
      return alone && embed ? <EmbedBox key={index} href={alone} embed={embed} /> : <p key={index} {...way(block.children)}>{drawInline(block.children)}</p>;
    }
    case "photos": {
      const figure = (photo: PhotoInText, key: number, inRow: boolean) => (
        <figure key={key} {...(inRow ? { style: { flexGrow: shapeOf(photo) } } : {})}>
          {draw.photo(photo, inRow)}
          {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
        </figure>
      );
      const [first, second] = block.photos;
      if (first && !second) return figure(first, index, false);
      return (
        <div key={index} data-photos="">
          {photoRows(block.photos, shapeOf).map((row, at) => (
            <div key={at}>{row.map((photo, place) => figure(photo, place, row.length > 1))}</div>
          ))}
        </div>
      );
    }
    case "quote":
      return <blockquote key={index}>{block.children.map((part, at) => drawBlock(part, at, draw))}</blockquote>;
    case "code":
      return (
        <pre key={index}>
          <code>{block.text}</code>
        </pre>
      );
    case "rule":
      return <hr key={index} />;
    case "list": {
      const items = block.items.map((item, at) => (
        // A one-paragraph item is only its words, so short lists stay tight.
        <li key={at} {...way(item.flatMap((part) => (part.type === "paragraph" ? part.children : [])))}>
          {item.map((part, inner) => (part.type === "paragraph" && item.filter((other) => other.type === "paragraph").length === 1 ? <Fragment key={inner}>{drawInline(part.children)}</Fragment> : drawBlock(part, inner, draw)))}
        </li>
      ));
      return block.ordered ? (
        <ol key={index} start={block.start}>
          {items}
        </ol>
      ) : (
        <ul key={index}>{items}</ul>
      );
    }
    case "table":
      return (
        <div key={index} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {block.head.map((cell, at) => (
                  <th key={at} scope="col">
                    {drawInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, at) => (
                <tr key={at}>
                  {row.map((cell, column) => (
                    <td key={column}>{drawInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function drawInline(parts: readonly Inline[]): ReactNode {
  return parts.map((part, index) => {
    switch (part.type) {
      case "text":
        return <Fragment key={index}>{keepNumbers(part.text)}</Fragment>;
      case "code":
        return <code key={index}>{part.text}</code>;
      case "break":
        return <br key={index} />;
      case "image":
        return <img key={index} src={part.src} alt={part.alt} loading="lazy" />;
      case "link":
        return (
          <SiteLink key={index} href={part.href}>
            {drawInline(part.children)}
          </SiteLink>
        );
      default:
        return createElement(part.type, { key: index }, drawInline(part.children));
    }
  });
}

// Draws text typed as Markdown: posts, pages, descriptions. The reading is
// done in core/markdown.ts, which never lets HTML from the text through.
import { createElement, Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { parseMarkdown, type Block, type Inline } from "../core/index.js";

export interface MarkdownProps {
  readonly text: string;
  readonly className?: string;
}

export function Markdown({ text, className }: MarkdownProps) {
  return <div className={`prose-text ${className ?? ""}`}>{parseMarkdown(text).map(drawBlock)}</div>;
}

function drawBlock(block: Block, index: number): ReactNode {
  switch (block.type) {
    case "heading":
      return createElement(`h${block.level}`, { key: index, id: block.id }, drawInline(block.children));
    case "paragraph":
      return <p key={index}>{drawInline(block.children)}</p>;
    case "photo":
      return (
        <figure key={index}>
          <img src={block.src} alt={block.alt} loading="lazy" decoding="async" />
          {block.caption ? <figcaption>{block.caption}</figcaption> : null}
        </figure>
      );
    case "quote":
      return <blockquote key={index}>{block.children.map(drawBlock)}</blockquote>;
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
        <li key={at}>{item.map((part, inner) => (part.type === "paragraph" && item.filter((other) => other.type === "paragraph").length === 1 ? <Fragment key={inner}>{drawInline(part.children)}</Fragment> : drawBlock(part, inner)))}</li>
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
        return part.text;
      case "code":
        return <code key={index}>{part.text}</code>;
      case "break":
        return <br key={index} />;
      case "image":
        return <img key={index} src={part.src} alt={part.alt} loading="lazy" />;
      case "link":
        return part.href.startsWith("/") ? (
          <Link key={index} to={part.href}>
            {drawInline(part.children)}
          </Link>
        ) : (
          <a key={index} href={part.href} {...(part.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {drawInline(part.children)}
          </a>
        );
      default:
        return createElement(part.type, { key: index }, drawInline(part.children));
    }
  });
}

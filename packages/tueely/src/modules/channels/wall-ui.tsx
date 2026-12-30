// Sayings the way people pass them on: each on a card in one of the site's
// own colours, with its words as big as they fit and who said them on the
// lower edge. All of one is on a board, on its own page and as today's.
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";
import { markdownText, type PictureView, type ShareView } from "../../core/index.js";
import { Markdown, PictureButton, ShareButton } from "../../ui/index.js";
import { fitWords, isFromRight, isTall } from "./fit.js";
import { coverTone } from "./tones.js";
import type { CardView, SayingView } from "./wall.js";
import { Painted } from "./week-ui.js";

/** In hundredths of the width around it. */
const cqw = (size: number) => `${size.toFixed(2)}cqw`;
/** How far the lines of these are from each other, for their size. */
const leadingOf = (text: string) => (isTall(text) ? 1.6 : 1.17);

/** Over this it's read, not looked at. */
const LONG = 620;

export interface SayingWordsProps {
  readonly saying: SayingView;
  /** How tall its picture gets at most. It's shown whole. */
  readonly photoClass?: string;
}

/** All of one: who's heard, the words, and who said them. As big as they go on a phone's screen, and on the upper half of a wide one. */
export function SayingWords({ saying: { lead, words, by, photo, length }, photoClass = "max-h-[min(85svh,52rem)]" }: SayingWordsProps) {
  const isLong = length > LONG;
  const paragraphs = isLong ? [] : words.split(/\n\s*\n/).map((paragraph) => markdownText(paragraph));
  const box = { width: 98, leading: leadingOf(words), least: 1 };
  return (
    <div className={`@container grid gap-6 lg:gap-7 ${isFromRight(words) ? "justify-items-end" : ""}`}>
      {photo ? <img src={photo.src} alt={photo.alt} className={`${photoClass} w-auto max-w-full rounded-photo`} /> : null}
      {lead ? (
        <p dir="auto" className="max-w-3xl whitespace-pre-line text-pretty text-lg font-semibold leading-snug lg:text-xl lg:leading-snug">
          {lead}
        </p>
      ) : null}
      {words ? (
        <blockquote
          className={`text-pretty [overflow-wrap:anywhere] ${isLong ? "max-w-3xl text-xl font-medium leading-relaxed" : `text-[length:max(1.5rem,var(--size))] font-bold leading-(--leading) @2xl:text-[length:max(1.625rem,var(--wide))]`}`}
          style={isLong ? undefined : ({ "--leading": box.leading, "--size": cqw(fitWords(paragraphs, { ...box, height: 130, most: 15 })), "--wide": cqw(fitWords(paragraphs, { ...box, height: 40, most: 9 })) } as CSSProperties)}
        >
          <Markdown text={words} className="text-[length:inherit] leading-[inherit]" />
        </blockquote>
      ) : null}
      {by ? (
        <p dir="auto" className="max-w-3xl whitespace-pre-line text-pretty text-lg font-semibold leading-snug">
          {by}
        </p>
      ) : null}
    </div>
  );
}

export interface SayingBoardProps {
  readonly saying: SayingView;
  /** "Today", or the heading of the section it's in. */
  readonly sign: ReactNode;
  /** What day that is. */
  readonly date: string;
  readonly share: ShareView;
  readonly picture: PictureView | null;
  /** In a section that's painted already, with a heading for the sign. */
  readonly isBare?: boolean;
  /** Beside its buttons. */
  readonly children?: ReactNode;
}

/** The one for today, beside the day. */
export function SayingBoard({ saying, sign, date, share, picture, isBare = false, children }: SayingBoardProps) {
  return (
    <Painted sign={sign} small={date} isBare={isBare} tone="tone-ink">
      <SayingWords saying={saying} photoClass="max-h-[min(64svh,32rem)]" />
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <ShareButton share={share} tone="primary" className="max-sm:flex-1" />
        <PictureButton picture={picture} className="max-sm:flex-1" />
        {children}
      </div>
    </Painted>
  );
}

export type SayingCard = CardView & { readonly share: ShareView; readonly picture: PictureView | null };

/** One this long gets two places on the wall, so its words can still be big. */
const WIDE = 300;
const isWide = ({ length, photo }: CardView) => length > WIDE && photo === null;

export interface SayingWallProps {
  readonly cards: readonly SayingCard[];
  /** "Read the rest", on one that's too long for its card. */
  readonly readOn: string;
  /** Which colour the first is painted with. */
  readonly paint?: number;
  readonly className?: string;
}

export function SayingWall({ cards, readOn, paint = 1, className }: SayingWallProps) {
  return (
    <ul className={`grid [grid-auto-flow:dense] gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5 ${className ?? ""}`}>
      {cards.map((card, index) => (
        // Four by five at least, behind the card. A fuller one makes its whole row taller.
        <li key={card.id} className={`grid *:[grid-area:1/1] ${isWide(card) ? "sm:col-span-2" : "sm:before:pb-[125%] sm:before:content-[''] sm:before:[grid-area:1/1]"}`}>
          <Card card={card} readOn={readOn} tone={coverTone(paint + index)} />
        </li>
      ))}
    </ul>
  );
}

/** How many lines a small text takes, with this many letters on one. */
const linesOf = (text: string, letters: number) => text.split("\n").reduce((sum, line) => sum + Math.ceil(line.length / letters), 0);

/** How big the words of a card are set: when it's narrow, and when it has two places. */
function sizesOf({ lead, words, by, photo }: CardView): CSSProperties {
  const leading = leadingOf(words.join(" "));
  const least = 1;
  // What's over and under them takes this much of the card's height.
  const narrow = (lead ? 5 + 6.5 * linesOf(lead, 36) : 0) + 7 * Math.max(0, Math.min(4, linesOf(by, 28)) - 1);
  const wide = (lead ? 2.5 + 3 * linesOf(lead, 80) : 0) + 3 * Math.max(0, Math.min(4, linesOf(by, 70)) - 1);
  return {
    "--leading": leading,
    "--size": cqw(fitWords(words, { width: 85, height: Math.max(34, (photo ? 40 : 93) - narrow), most: 17, least, leading })),
    "--wide": cqw(fitWords(words, { width: 92, height: Math.max(20, 46 - wide), most: 7.5, least, leading })),
  } as CSSProperties;
}

function Card({ card, readOn, tone }: { readonly card: SayingCard; readonly readOn: string; readonly tone: string }) {
  const { href, name, lead, words, by, photo, share, picture, isCut } = card;
  const isPicture = photo !== null && words.length === 0;
  const isRight = isFromRight(words[0] ?? by);
  return (
    <article className={`@container relative flex min-w-0 flex-col rounded-photo ${tone}`}>
      {isPicture ? <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" className="max-h-[125cqw] w-full rounded-t-photo object-contain" {...shapeOf(photo)} /> : null}
      <div className={`flex flex-1 flex-col gap-4 ${isPicture ? "px-[7.2cqw] py-3" : "p-[7.2cqw] @lg:p-[3.6cqw]"}`}>
        {photo && !isPicture ? <img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" className="mb-1 max-h-[66cqw] w-auto max-w-full self-start rounded-[calc(var(--radius-photo)*0.6)]" {...shapeOf(photo)} /> : null}
        {lead ? (
          <p dir="auto" className="whitespace-pre-line text-pretty font-semibold leading-snug">
            {lead}
          </p>
        ) : null}
        {words.length > 0 ? (
          <blockquote style={sizesOf(card)} className="grid gap-[0.6em] text-pretty text-[length:max(1.0625rem,var(--size))] font-bold leading-(--leading) [overflow-wrap:anywhere] @lg:text-[length:max(1.125rem,var(--wide))]">
            {words.map((paragraph, index) => (
              <p key={index} dir="auto" className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </blockquote>
        ) : null}
        {isCut ? <span className="font-semibold underline underline-offset-4">{readOn}</span> : null}
        <div className={`mt-auto flex items-end justify-between gap-4 ${isRight ? "flex-row-reverse" : ""}`}>
          <p dir="auto" className="line-clamp-4 min-w-0 whitespace-pre-line text-pretty text-[0.9375rem] font-semibold leading-snug">
            {by}
          </p>
          {/* Over the link that the whole card is. */}
          <div className={`relative z-10 -mb-3 flex ${isRight ? "-ml-3" : "-mr-3"}`}>
            <ShareButton share={share} isIcon tone="ghost" />
            <PictureButton picture={picture} iconFor={name} tone="ghost" />
          </div>
        </div>
      </div>
      <Link to={href} prefetch="intent" aria-label={name} className="absolute inset-0 rounded-photo -outline-offset-4" />
    </article>
  );
}

/** Its place is kept before it's there. */
const shapeOf = ({ shape }: NonNullable<CardView["photo"]>) => (shape ? { style: { aspectRatio: shape } } : {});

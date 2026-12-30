// import { ReviewQuote } from "tueely/reviews/ui"
// What someone said: the words first, then who said them.
import { SiteLink, Stars } from "../../ui/index.js";
import type { ReviewView } from "./server.js";

export interface ReviewQuoteProps {
  readonly review: ReviewView;
  /** "lead" sets it big, for the one to read first. */
  readonly size?: "lead" | "normal";
  readonly className?: string;
}

/** Big for a few words, smaller for a page of them. */
const LEAD = (letters: number) =>
  letters <= 220
    ? "text-2xl font-semibold leading-snug sm:text-3xl lg:text-[2.5rem] lg:leading-[1.2]"
    : letters <= 480
      ? "text-xl font-semibold leading-snug sm:text-2xl lg:text-[1.75rem] lg:leading-[1.35]"
      : "text-lg font-medium leading-relaxed sm:text-xl sm:leading-relaxed";

export function ReviewQuote({ review, size = "normal", className }: ReviewQuoteProps) {
  const lead = size === "lead";
  const { rating, more, from, date } = review;
  return (
    <figure id={review.anchor} className={`scroll-mt-24 ${className ?? ""}`}>
      {rating === null ? null : <Stars rating={rating} label={review.stars} className={`mb-4 ${lead ? "text-2xl" : "text-lg"}`} />}
      <blockquote dir="auto" className={`whitespace-pre-line text-pretty ${lead ? LEAD(review.text.length) : "text-lg leading-relaxed"}`}>
        {review.text}
        {more ? (
          <>
            {" "}
            <SiteLink href={more.href} className="tap-box whitespace-nowrap text-base font-semibold underline underline-offset-4">
              {more.label}
            </SiteLink>
          </>
        ) : null}
      </blockquote>
      <figcaption className={`flex flex-wrap gap-x-4 gap-y-0.5 ${lead ? "mt-6 text-lg" : "mt-4"}`}>
        <span className="font-bold">{review.name}</span>
        {date ? <span className="text-muted-foreground">{date}</span> : null}
        {from ? (
          from.href ? (
            <a href={from.href} target="_blank" rel="noopener noreferrer" className="tap-box text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {from.text}
            </a>
          ) : (
            <span className="text-muted-foreground">{from.text}</span>
          )
        ) : null}
      </figcaption>
      {review.reply ? (
        <div className="mt-5 border-l-4 border-primary pl-4">
          <p className="text-sm font-bold">{review.reply.title}</p>
          <p className="mt-1 whitespace-pre-line leading-relaxed text-muted-foreground">{review.reply.text}</p>
        </div>
      ) : null}
    </figure>
  );
}

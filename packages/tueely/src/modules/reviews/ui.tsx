// import { ReviewQuote } from "tueely/reviews/ui"
// What someone said: the words first, then who said them.
import { Stars } from "../../ui/index.js";
import type { ReviewView } from "./server.js";

export interface ReviewQuoteProps {
  readonly review: ReviewView;
  /** "lead" sets it big, for the one to read first. */
  readonly size?: "lead" | "normal";
  readonly className?: string;
}

export function ReviewQuote({ review, size = "normal", className }: ReviewQuoteProps) {
  const lead = size === "lead";
  return (
    <figure className={className}>
      <Stars rating={review.rating} label={review.stars} className={lead ? "text-2xl" : "text-lg"} />
      <blockquote className={`mt-4 whitespace-pre-line text-pretty ${lead ? "text-2xl font-semibold leading-snug sm:text-3xl lg:text-[2.5rem] lg:leading-[1.2]" : "text-lg leading-relaxed"}`}>{review.text}</blockquote>
      <figcaption className={`flex flex-wrap gap-x-4 gap-y-0.5 ${lead ? "mt-6 text-lg" : "mt-4"}`}>
        <span className="font-bold">{review.name}</span>
        <span className="opacity-70">{review.date}</span>
        {review.from ? (
          review.from.href ? (
            <a href={review.from.href} target="_blank" rel="noopener noreferrer" className="tap-box underline underline-offset-4 opacity-70 hover:opacity-100">
              {review.from.text}
            </a>
          ) : (
            <span className="opacity-70">{review.from.text}</span>
          )
        ) : null}
      </figcaption>
      {review.reply ? (
        <div className="mt-5 border-l-4 border-primary pl-4">
          <p className="text-sm font-bold">{review.reply.title}</p>
          <p className="mt-1 whitespace-pre-line leading-relaxed opacity-80">{review.reply.text}</p>
        </div>
      ) : null}
    </figure>
  );
}

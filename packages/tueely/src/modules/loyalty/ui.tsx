// import { PunchCard } from "tueely/loyalty/ui"
// The stamp card itself: a stamp for each visit, and a gift in the last
// place. The stamps sit a little crooked, as if someone put them there.
import type { ReactNode } from "react";
import { IconGift, IconStar } from "../../ui/index.js";

export interface PunchCardProps {
  /** Who it's from: the business's name. */
  readonly name: string;
  readonly stamps: number;
  /** Places on the card. */
  readonly total: number;
  /** Read out in place of the stamps: "4 of 10 stamps". */
  readonly label: string;
  /** Under the stamps, on the left: what the last one gets. */
  readonly children?: ReactNode;
  /** Under the stamps, on the right: whose card it is, its code. */
  readonly aside?: ReactNode;
  readonly className?: string;
}

/** Degrees off straight for each place, the same every time. */
const TILT = [-9, 6, -4, 11, -7, 3, 9, -12, 5, -6, 8, -3, 12, -8, 4, -10, 7, -5, 10, -2];

export function PunchCard({ name, stamps, total, label, children, aside, className }: PunchCardProps) {
  const columns = total <= 6 ? total : Math.ceil(total / 2);
  return (
    <div className={`overflow-hidden rounded-[min(var(--radius-card),1.5rem)] bg-primary p-5 text-primary-foreground shadow-[0_1.5rem_3rem_-1.5rem_rgb(0_0_0/0.35)] sm:p-7 ${className ?? ""}`}>
      <p className="display-md max-w-[14ch]">{name}</p>
      <div role="img" aria-label={label} className="mt-6 grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, index) => {
          const stamped = index < stamps;
          const last = index === total - 1;
          return (
            <span key={index} className={`grid aspect-square max-w-20 place-items-center rounded-full border-2 border-current ${stamped ? "" : "opacity-45"} ${last && !stamped ? "border-dashed opacity-90!" : ""}`}>
              {stamped ? (
                <span className="grid size-[86%] place-items-center rounded-full bg-primary-foreground text-primary" style={{ transform: `rotate(${TILT[index % TILT.length]}deg) translate(${(index % 3) - 1}px, ${(index % 2) - 0.5}px)` }}>
                  {last ? <IconGift className="size-1/2" /> : <IconStar className="size-1/2 fill-current" />}
                </span>
              ) : last ? (
                <IconGift className="size-1/2" />
              ) : null}
            </span>
          );
        })}
      </div>
      {children || aside ? (
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="max-w-[24ch] leading-snug">{children}</div>
          {aside}
        </div>
      ) : null}
    </div>
  );
}

// The top of the home page: the business's name painted across it like the
// sign above a shop, a photo, and what people come to do.
import type { ReactNode } from "react";
import type { HoursStatus, NavLink } from "../../core/index.js";
import { buttonClass, OpenStatus, Photo, Sign, SiteLink } from "../../ui/index.js";
import type { HeroLayout } from "./home.js";

export interface HeroProps {
  readonly layout: HeroLayout;
  /** What the sign says. */
  readonly sign: string;
  readonly text: string | null;
  readonly photo: string | null;
  readonly photoAlt: string;
  readonly actions: readonly NavLink[];
  readonly status: HoursStatus | null;
}

/** The sign leaves room for the words and the buttons in the first screen, on a phone and on a laptop's low window. */
const FIRST_SCREEN = "[--sign-most:max(13rem,calc(100svh-21rem))]";

export function Hero({ layout, sign, text, photo, photoAlt, actions, status }: HeroProps) {
  const words = (
    <div className="grid justify-items-start gap-6">
      {text ? <p className="max-w-[26ch] text-balance text-[clamp(1.375rem,1.1rem+0.9vw,1.875rem)] font-semibold leading-[1.22]">{text}</p> : null}
      <Actions actions={actions} />
      {status ? <OpenStatus status={status} className="text-[0.9375rem]!" /> : null}
    </div>
  );

  if (layout === "split" && photo) {
    return (
      <Board className="lg:grid lg:min-h-[min(46rem,calc(100svh-7.5rem))] lg:grid-cols-2">
        <div className="site-width flex flex-col justify-between gap-10 pb-10 pt-4 lg:ml-auto lg:mr-0 lg:max-w-[44rem] lg:pb-14 lg:pr-12 lg:pt-8">
          <h1>
            <Sign text={sign} raise lines={{ phone: 3, wide: 3 }} tallest={1} low={0.55} className={`${FIRST_SCREEN} lg:[--sign-most:max(15rem,calc(100svh-27rem))]`} />
          </h1>
          {words}
        </div>
        <Photo priority src={photo} alt={photoAlt} className="aspect-[4/5] sm:aspect-[16/10] lg:aspect-auto lg:h-full" imageClassName="tueely-settle" />
      </Board>
    );
  }

  if (layout === "sign" || !photo) {
    return (
      <Board className="pb-14 lg:pb-20">
        <div className="site-width grid gap-10 pt-4 lg:gap-14 lg:pt-8">
          <h1>
            <Sign text={sign} raise className={`${FIRST_SCREEN} lg:[--sign-most:max(13rem,calc(100svh-26rem))]`} />
          </h1>
          {words}
        </div>
      </Board>
    );
  }

  return (
    <>
      <Board>
        <div className="site-width pt-3 lg:pt-6">
          <h1>
            <Sign text={sign} raise className={`${FIRST_SCREEN} lg:[--sign-most:max(15rem,calc(100svh-32rem))]`} />
          </h1>
          <div className="mt-7 grid items-end gap-x-12 gap-y-9 lg:mt-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
            <div className="lg:pb-12">{words}</div>
            {/* Hangs over the edge of the board, onto the page. */}
            <Photo
              priority
              src={photo}
              alt={photoAlt}
              className="-mb-10 aspect-[5/4] w-full rounded-photo sm:aspect-[16/9] lg:-mb-16 lg:aspect-[16/8.6] lg:max-h-[max(18rem,calc(100svh-20rem))]"
              imageClassName="tueely-settle"
            />
          </div>
        </div>
      </Board>
      <div aria-hidden="true" className="h-10 lg:h-16" />
    </>
  );
}

function Board({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <section className={`bg-primary text-primary-foreground [--color-ring:var(--color-primary-foreground)] ${className ?? ""}`}>{children}</section>;
}

function Actions({ actions }: { readonly actions: readonly NavLink[] }) {
  if (actions.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-3">
      {actions.slice(0, 2).map((action, index) => (
        <SiteLink key={action.href} href={action.href} className={buttonClass(index === 0 ? "reverse" : "outline", "lg")}>
          {action.label}
        </SiteLink>
      ))}
    </p>
  );
}

// The cart in the site's frame: a button in the header, the panel it opens,
// and a bar at the bottom of a phone's screen while there's something in it.
// tueely/site puts them on every page when the site takes orders.
import { useRef } from "react";
import { Link, useLocation, useRouteLoaderData } from "react-router";
import { buttonClass, formatPrice, IconButton, IconMinus, IconPlus, IconShoppingBag, Sheet, useStuckHeight } from "../../ui/index.js";
import { useCart } from "./cart.js";

/** The words the cart needs, from the loader: wordsFor(site.t, CART_WORDS). */
export const CART_WORDS = [
  "ordering.cart.title",
  "ordering.cart.empty",
  "ordering.cart.emptyHint",
  "ordering.cart.browse",
  "ordering.cart.remove",
  "ordering.cart.less",
  "ordering.cart.more",
  "ordering.cart.note",
  "ordering.checkout.title",
  "ordering.totals.subtotal",
  "ordering.viewCart",
  "ordering.close",
  "ordering.paused",
  "ordering.activeOrder",
  "ordering.activeOrderLink",
] as const;

export interface CartFrame {
  readonly checkoutHref: string;
  /** The order page's address with "__token__" in it, to link to the order just placed. */
  readonly orderHref: string;
  /** Where to choose something. */
  readonly browseHref: string;
  readonly paused: boolean;
  readonly currency: string;
  readonly locale: string;
  readonly words: Readonly<Record<(typeof CART_WORDS)[number], string>>;
}

const PANEL = "site-cart";

/** Whether the site's frame has the cart, so a page needn't draw its own bar. */
export function useFrameCart(): boolean {
  const root = useRouteLoaderData("root") as { cart?: unknown } | undefined;
  return Boolean(root?.cart);
}

/** For the header: how many things are in the cart. Opens the panel. */
export function CartButton({ cart: { words }, className }: { readonly cart: CartFrame; readonly className?: string }) {
  const { count } = useCart();
  return (
    <button type="button" popoverTarget={PANEL} aria-label={`${words["ordering.viewCart"]}${count > 0 ? `: ${count}` : ""}`} className={`relative grid size-11 cursor-pointer place-items-center rounded-control hover:bg-current/8 ${className ?? ""}`}>
      <IconShoppingBag className="size-5.5" />
      {count > 0 ? (
        <span key={count} className="type-figures tueely-pop absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-xs font-bold text-ink-foreground in-data-[tone=brand]:bg-primary-foreground in-data-[tone=brand]:text-primary">
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** The panel itself: what's in the cart, how many of each, and the way to checkout. */
export function CartPanel({ cart: frame }: { readonly cart: CartFrame }) {
  const cart = useCart();
  const { words, currency, locale } = frame;
  const money = (minor: number) => formatPrice(minor, currency, locale);
  return (
    <Sheet
      id={PANEL}
      title={words["ordering.cart.title"]}
      closeLabel={words["ordering.close"]}
      footer={
        cart.count > 0 ? (
          <div className="grid gap-4">
            <p className="flex items-baseline justify-between gap-4 text-lg font-bold">
              <span>{words["ordering.totals.subtotal"]}</span>
              <span className="type-figures">{money(cart.subtotalMinor)}</span>
            </p>
            <p className="-mt-2 text-sm text-muted-foreground">{frame.paused ? words["ordering.paused"] : words["ordering.cart.note"]}</p>
            <Link to={frame.checkoutHref} className={buttonClass("primary", "lg")}>
              {words["ordering.checkout.title"]}
            </Link>
          </div>
        ) : undefined
      }
    >
      {cart.recent ? (
        <p className="flex items-center justify-between gap-4 bg-primary-soft px-6 py-3.5 text-sm font-medium">
          {recentText(words["ordering.activeOrder"], cart.recent.code)}
          <Link to={frame.orderHref.replace("__token__", encodeURIComponent(cart.recent.token))} className="tap-box shrink-0 font-bold underline underline-offset-4">
            {words["ordering.activeOrderLink"]}
          </Link>
        </p>
      ) : null}
      {cart.count === 0 ? (
        <div className="grid min-h-[60%] place-content-center gap-3 px-8 py-16 text-center">
          <p className="display-sm">{words["ordering.cart.empty"]}</p>
          <p className="text-muted-foreground">{words["ordering.cart.emptyHint"]}</p>
          <Link to={frame.browseHref} className={`${buttonClass("primary")} mt-3 justify-self-center`}>
            {words["ordering.cart.browse"]}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border px-6">
          {cart.items.map((line) => (
            <li key={line.key} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 py-5">
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{line.name}</p>
                {line.optionText ? <p className="mt-0.5 text-sm text-muted-foreground">{line.optionText}</p> : null}
                {line.notes ? <p className="mt-0.5 text-sm italic text-muted-foreground">{line.notes}</p> : null}
              </div>
              <p className="type-figures text-right font-semibold">{money(line.unitPriceMinor * line.quantity)}</p>
              <Stepper
                quantity={line.quantity}
                less={`${words["ordering.cart.less"]}: ${line.name}`}
                more={`${words["ordering.cart.more"]}: ${line.name}`}
                onChange={(quantity) => cart.setQuantity(line.key, quantity)}
              />
              <button type="button" onClick={() => cart.remove(line.key)} className="tap-box cursor-pointer justify-self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                {words["ordering.cart.remove"]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

/** Along the bottom of a phone's screen, where a thumb is. */
export function CartStrip({ cart: frame }: { readonly cart: CartFrame }) {
  const cart = useCart();
  const { pathname } = useLocation();
  const strip = useRef<HTMLDivElement>(null);
  const isThere = cart.count > 0 && pathname !== frame.checkoutHref;
  // The help button sits above it.
  useStuckHeight(strip, "--strip-height", isThere);
  if (!isThere) return null;
  return (
    <div ref={strip} className="sticky bottom-(--player-height,0px) z-30 border-t border-border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:hidden">
      <button type="button" popoverTarget={PANEL} className={`${buttonClass("primary", "lg")} w-full justify-between!`}>
        <span className="flex items-center gap-2.5">
          <span className="type-figures grid h-6 min-w-6 place-items-center rounded-full bg-(--page-primary-tint) px-1.5 text-sm">{cart.count}</span>
          {frame.words["ordering.viewCart"]}
        </span>
        <span className="type-figures">{formatPrice(cart.subtotalMinor, frame.currency, frame.locale)}</span>
      </button>
    </div>
  );
}

export interface StepperProps {
  readonly quantity: number;
  /** What each button does, for people who can't see them. */
  readonly less: string;
  readonly more: string;
  readonly onChange: (quantity: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly className?: string;
}

/** One less, how many, one more. */
export function Stepper({ quantity, less, more, onChange, min = 0, max = 999, className }: StepperProps) {
  return (
    <div className={`inline-flex w-fit items-center rounded-control border border-border ${className ?? ""}`}>
      <IconButton aria-label={less} disabled={quantity <= min} onClick={() => onChange(quantity - 1)} className="min-h-10!">
        <IconMinus className="size-4" />
      </IconButton>
      <span aria-live="polite" className="type-figures min-w-7 text-center text-[0.9375rem] font-bold">
        {quantity}
      </span>
      <IconButton aria-label={more} disabled={quantity >= max} onClick={() => onChange(quantity + 1)} className="min-h-10!">
        <IconPlus className="size-4" />
      </IconButton>
    </div>
  );
}

/** "Your order A7F2", from "Your order {code}: {status}": the status is on the order's own page. */
export function recentText(text: string, code: string): string {
  return text.replace("{code}", code).replace("{status}", "").replace(/[:\s]+$/, "");
}

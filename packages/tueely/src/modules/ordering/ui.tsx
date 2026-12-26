// What the catalog's pages show when ordering is on: an add button on each
// item, and a dialog for its choices. Other modules and sites import these,
// and the cart's own parts, from here.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Button, buttonClass, formatPrice, IconButton, IconCheck, IconClose, IconPlus, TextArea } from "../../ui/index.js";
import { useCart } from "./cart.js";
import { recentText, Stepper, useFrameCart } from "./cart-panel.js";

export { cartForServer, lineKey, useCart } from "./cart.js";
export type { Cart, CartItem, RecentOrder } from "./cart.js";
export { CART_WORDS, CartButton, CartPanel, CartStrip, Stepper, useFrameCart } from "./cart-panel.js";
export type { CartFrame, StepperProps } from "./cart-panel.js";

/** The words the components need, from the loader: wordsFor(site.t, ORDERING_UI_WORDS). */
export const ORDERING_UI_WORDS = [
  "ordering.add",
  "ordering.addToCart",
  "ordering.added",
  "ordering.addFor",
  "ordering.viewCart",
  "ordering.cartCount",
  "ordering.cartCountOne",
  "ordering.chooseOne",
  "ordering.chooseUpTo",
  "ordering.chooseBetween",
  "ordering.required",
  "ordering.itemNotes",
  "ordering.cart.less",
  "ordering.cart.more",
  "ordering.close",
  "ordering.activeOrder",
  "ordering.activeOrderLink",
  "ordering.paused",
  "catalog.soldOut",
] as const;

export type OrderingWords = Readonly<Record<(typeof ORDERING_UI_WORDS)[number], string>>;

/** An item as the add button needs it. */
export interface AddableItem {
  readonly id: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly isSoldOut: boolean;
  readonly groups: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly minSelect: number;
    readonly maxSelect: number;
    readonly options: ReadonlyArray<{ readonly id: string; readonly name: string; readonly priceMinor: number; readonly isDefault: boolean; readonly isAvailable: boolean }>;
  }>;
}

export interface AddToCartProps {
  readonly item: AddableItem;
  readonly words: OrderingWords;
  readonly currency: string;
  readonly locale: string;
  /** Ordering paused: the button shows, switched off. */
  readonly paused?: boolean;
  /** "plus" is a small round button for a list; "button" says what it does. Default "button". */
  readonly look?: "button" | "plus";
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}

const fill = (text: string, values: Readonly<Record<string, string | number>>) => text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));

/** "Add": straight into the cart, or a dialog first when the item has choices. */
export function AddToCart({ item, words, currency, locale, paused = false, look = "button", size = "sm", className }: AddToCartProps) {
  const cart = useCart();
  const [added, setAdded] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1500);
    return () => window.clearTimeout(timer);
  }, [added]);

  if (item.isSoldOut) {
    return <span className={`text-sm font-medium text-muted-foreground ${className ?? ""}`}>{words["catalog.soldOut"]}</span>;
  }
  const hasChoices = item.groups.some((group) => group.options.length > 0);
  const shared = {
    type: "button" as const,
    disabled: paused || !cart.ready,
    title: paused ? words["ordering.paused"] : undefined,
    "aria-label": `${words["ordering.addToCart"]}: ${item.name}`,
    onClick: () => {
      if (hasChoices) {
        setOpen(true);
        return;
      }
      cart.add({ itemId: item.id, name: item.name, unitPriceMinor: item.priceMinor, optionIds: [], optionText: "", notes: "" });
      setAdded(true);
    },
  };
  return (
    <>
      {look === "plus" ? (
        <IconButton {...shared} tone="primary" className={`${added ? "bg-success! text-success-foreground!" : ""} ${className ?? ""}`}>
          {added ? <IconCheck /> : <IconPlus />}
        </IconButton>
      ) : (
        <Button {...shared} size={size} tone="primary" className={`${added ? "bg-success! text-success-foreground!" : ""} ${className ?? ""}`}>
          {added ? <IconCheck className="size-[1.1em]" /> : <IconPlus className="size-[1.1em]" />}
          {added ? words["ordering.added"] : words["ordering.add"]}
        </Button>
      )}
      <span role="status" className="sr-only">
        {added ? `${words["ordering.added"]}: ${item.name}` : ""}
      </span>
      {open ? (
        <ChoicesDialog
          item={item}
          words={words}
          currency={currency}
          locale={locale}
          onClose={() => setOpen(false)}
          onAdd={(choice) => {
            cart.add({ itemId: item.id, name: item.name, ...choice }, choice.quantity);
            setOpen(false);
            setAdded(true);
          }}
        />
      ) : null}
    </>
  );
}

export interface ChoicesDialogProps {
  readonly item: AddableItem;
  readonly words: OrderingWords;
  readonly currency: string;
  readonly locale: string;
  readonly onClose: () => void;
  readonly onAdd: (choice: { unitPriceMinor: number; optionIds: string[]; optionText: string; notes: string; quantity: number }) => void;
}

/** A dialog to pick an item's choices, a quantity and a note. The till uses it too. */
export function ChoicesDialog({ item, words, currency, locale, onClose, onAdd }: ChoicesDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(item.groups.flatMap((group) => group.options.filter((option) => option.isDefault && option.isAvailable).slice(0, group.maxSelect).map((option) => option.id))),
  );
  const [notes, setNotes] = useState("");
  const [quantity, setQuantity] = useState(1);
  // Open as a modal once it's on the page. There's no cleanup: taking the
  // dialog off the page closes it, and closing it here would fire its close
  // event, which shuts it again when React runs effects twice in development.
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const options = item.groups.flatMap((group) => group.options);
  const unitPrice = item.priceMinor + options.filter((option) => picked.has(option.id)).reduce((sum, option) => sum + option.priceMinor, 0);
  const missing = item.groups.find((group) => {
    const count = group.options.filter((option) => picked.has(option.id)).length;
    const available = group.options.filter((option) => option.isAvailable).length;
    return count < Math.min(group.minSelect, available);
  });
  const toggle = (groupId: string, optionId: string) => {
    const group = item.groups.find((entry) => entry.id === groupId);
    if (!group) return;
    setPicked((current) => {
      const next = new Set(current);
      if (group.maxSelect === 1) {
        for (const option of group.options) next.delete(option.id);
        next.add(optionId);
        return next;
      }
      if (next.has(optionId)) next.delete(optionId);
      else if (group.options.filter((option) => next.has(option.id)).length < group.maxSelect) next.add(optionId);
      return next;
    });
  };
  const rule = (group: AddableItem["groups"][number]) =>
    group.maxSelect === 1
      ? words["ordering.chooseOne"]
      : group.minSelect > 0
        ? fill(words["ordering.chooseBetween"], { min: group.minSelect, max: group.maxSelect })
        : fill(words["ordering.chooseUpTo"], { max: group.maxSelect });

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby={`choices-${item.id}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="tueely-dialog on-card m-auto w-[min(34rem,calc(100vw-1.5rem))] overflow-hidden rounded-[min(var(--radius-card),1.5rem)] p-0 shadow-2xl"
    >
      <form
        method="dialog"
        className="flex max-h-[88dvh] flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (missing) return;
          const chosen = options.filter((option) => picked.has(option.id));
          onAdd({ unitPriceMinor: unitPrice, optionIds: chosen.map((option) => option.id), optionText: chosen.map((option) => option.name).join(", "), notes: notes.trim(), quantity });
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border py-4 pl-6 pr-3">
          <h2 id={`choices-${item.id}`} className="display-sm pt-1.5">
            {item.name}
          </h2>
          <IconButton aria-label={words["ordering.close"]} onClick={onClose}>
            <IconClose />
          </IconButton>
        </div>
        <div className="flex flex-col gap-7 overflow-y-auto overscroll-contain px-6 py-6">
          {item.groups.map((group) => (
            <fieldset key={group.id}>
              <legend className="flex w-full items-baseline justify-between gap-3">
                <span className="font-bold">{group.name}</span>
                <span className="text-sm text-muted-foreground">
                  {rule(group)}
                  {group.minSelect > 0 ? `, ${words["ordering.required"].toLowerCase()}` : ""}
                </span>
              </legend>
              <div className="mt-2 divide-y divide-border border-y border-border">
                {group.options.map((option) => (
                  <label key={option.id} className={`flex items-center justify-between gap-3 py-3 ${option.isAvailable ? "cursor-pointer" : "opacity-50"}`}>
                    <span className="flex items-center gap-3.5">
                      <input
                        type={group.maxSelect === 1 ? "radio" : "checkbox"}
                        name={`group-${group.id}`}
                        checked={picked.has(option.id)}
                        disabled={!option.isAvailable}
                        onChange={() => toggle(group.id, option.id)}
                        className="size-5 accent-[var(--color-link)]"
                      />
                      <span className="font-medium">
                        {option.name}
                        {option.isAvailable ? "" : ` (${words["catalog.soldOut"].toLowerCase()})`}
                      </span>
                    </span>
                    {option.priceMinor !== 0 ? <span className="type-figures text-muted-foreground">+{formatPrice(option.priceMinor, currency, locale)}</span> : null}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {words["ordering.itemNotes"]}
            <TextArea rows={2} maxLength={200} value={notes} onChange={(event) => setNotes(event.target.value)} className="font-normal" />
          </label>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-4">
          <Stepper quantity={quantity} min={1} max={99} less={words["ordering.cart.less"]} more={words["ordering.cart.more"]} onChange={setQuantity} />
          <Button size="lg" disabled={Boolean(missing)} className="flex-1">
            {fill(words["ordering.addFor"], { price: formatPrice(unitPrice * quantity, currency, locale) })}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export interface CartBarProps {
  readonly checkoutHref: string;
  /** The order page's address with "__token__" in it, to link to the order just placed. */
  readonly orderHref: string;
  readonly words: OrderingWords;
  readonly currency: string;
  readonly locale: string;
}

/**
 * A bar at the bottom of the screen: the cart's count and subtotal, and the
 * way to checkout. For a site with its own frame. With tueely/site's frame
 * it draws nothing, because the header has the cart already.
 */
export function CartBar({ checkoutHref, orderHref, words, currency, locale }: CartBarProps) {
  const cart = useCart();
  const framed = useFrameCart();
  if (framed || !cart.ready) return null;
  const bar = "sticky bottom-(--player-height,0px) z-20 mt-8 border-t border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur";
  if (cart.count === 0) {
    if (!cart.recent) return null;
    return (
      <div className={bar}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 text-sm font-medium">
          <span>{recentText(words["ordering.activeOrder"], cart.recent.code)}</span>
          <Link to={orderHref.replace("__token__", encodeURIComponent(cart.recent.token))} className={buttonClass("secondary", "sm")}>
            {words["ordering.activeOrderLink"]}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className={bar}>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <span className="flex items-baseline gap-3 text-sm text-foreground">
          {cart.count === 1 ? words["ordering.cartCountOne"] : fill(words["ordering.cartCount"], { count: cart.count })}
          <strong className="type-figures text-base">{formatPrice(cart.subtotalMinor, currency, locale)}</strong>
        </span>
        <Link to={checkoutHref} className={buttonClass("primary", "md")}>
          {words["ordering.viewCart"]}
        </Link>
      </div>
    </div>
  );
}

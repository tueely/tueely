// The cart, kept in the browser's localStorage: it survives a reload and is
// the same in every tab. Prices here are only for showing; the server
// prices the order again from the catalog.
import { useSyncExternalStore } from "react";

export interface CartItem {
  /** The same item with the same choices and notes is one line. */
  readonly key: string;
  readonly itemId: string;
  readonly name: string;
  /** One of them, choices included, as the page showed it. */
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly optionIds: readonly string[];
  /** "Large, Extra cheese" */
  readonly optionText: string;
  readonly notes: string;
}

/** An order placed from this browser, to link back to it. */
export interface RecentOrder {
  readonly token: string;
  readonly code: string;
  readonly at: number;
}

interface Stored {
  readonly version: 1;
  readonly items: readonly CartItem[];
  readonly recent: RecentOrder | null;
}

const KEY = "tueely.cart";
const EMPTY: Stored = Object.freeze({ version: 1, items: Object.freeze([]), recent: null });
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: Stored = EMPTY;

function read(): Stored {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // Storage blocked: an empty cart that lasts the page.
    return cached;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = parse(raw);
  return cached;
}

function parse(raw: string | null): Stored {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    if (value.version !== 1 || !Array.isArray(value.items)) return EMPTY;
    const items = value.items.filter(
      (item): item is CartItem =>
        typeof item === "object" && item !== null && typeof item.itemId === "string" && typeof item.key === "string" && Number.isInteger(item.quantity) && item.quantity > 0,
    );
    const recent = value.recent && typeof value.recent.token === "string" && typeof value.recent.code === "string" ? value.recent : null;
    return { version: 1, items, recent };
  } catch {
    return EMPTY;
  }
}

function write(next: Stored): void {
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cached = next;
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    // Kept in memory for this page.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The key that makes the same item with the same choices one line. */
export function lineKey(itemId: string, optionIds: readonly string[], notes: string): string {
  return [itemId, [...optionIds].sort().join("+"), notes.trim()].join("|");
}

export interface Cart {
  readonly items: readonly CartItem[];
  readonly count: number;
  readonly subtotalMinor: number;
  readonly recent: RecentOrder | null;
  /** False while the page is first drawn, before the browser's cart is read. */
  readonly ready: boolean;
  add(item: Omit<CartItem, "key" | "quantity">, quantity?: number): void;
  setQuantity(key: string, quantity: number): void;
  remove(key: string): void;
  clear(): void;
  /** Empties the cart once an order is placed, and remembers the order. */
  placed(order: { token: string; code: string }): void;
}

const MAX_QUANTITY = 999;

/** The cart, and what changes it. Works in any component: no provider needed. */
export function useCart(): Cart {
  const stored = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const update = (change: (items: CartItem[]) => CartItem[]) => {
    const current = read();
    write({ ...current, items: change([...current.items]) });
  };
  return {
    items: stored.items,
    count: stored.items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalMinor: stored.items.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0),
    recent: stored.recent && Date.now() - stored.recent.at < 12 * 3_600_000 ? stored.recent : null,
    ready,
    add(item, quantity = 1) {
      const key = lineKey(item.itemId, item.optionIds, item.notes);
      update((items) => {
        const found = items.findIndex((line) => line.key === key);
        if (found === -1) return [...items, { ...item, key, quantity: Math.min(quantity, MAX_QUANTITY) }];
        const line = items[found]!;
        items[found] = { ...line, ...item, key, quantity: Math.min(line.quantity + quantity, MAX_QUANTITY) };
        return items;
      });
    },
    setQuantity(key, quantity) {
      update((items) =>
        quantity < 1 ? items.filter((line) => line.key !== key) : items.map((line) => (line.key === key ? { ...line, quantity: Math.min(Math.floor(quantity), MAX_QUANTITY) } : line)),
      );
    },
    remove(key) {
      update((items) => items.filter((line) => line.key !== key));
    },
    clear() {
      update(() => []);
    },
    placed(order) {
      write({ version: 1, items: [], recent: { token: order.token, code: order.code, at: Date.now() } });
    },
  };
}

/** The cart as the server takes it. */
export function cartForServer(items: readonly CartItem[]) {
  return items.map((item) => ({ itemId: item.itemId, quantity: item.quantity, optionIds: item.optionIds, notes: item.notes }));
}

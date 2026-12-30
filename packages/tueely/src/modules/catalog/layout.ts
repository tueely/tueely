// How the owner lists items: the setting "catalog.layout", as a card's layout.

/** "feature" is the first of a few favourites, and "lead" the first of a list. The owner's choice is one of the others. */
export type ItemLayout = "card" | "cover" | "row" | "feature" | "lead";

/**
 * A list stands in two columns, where an odd number of items would leave a
 * hole at the end. The first one then goes across both, with a big photo.
 */
export const hasLead = (items: readonly { readonly imageUrl: string | null; readonly isSoldOut: boolean }[]): boolean => items.length > 2 && items.length % 2 === 1 && Boolean(items[0]?.imageUrl) && !items[0]?.isSoldOut;

export const itemLayout = (setting: string | undefined): "card" | "cover" | "row" => (setting === "list" ? "row" : setting === "covers" ? "cover" : "card");

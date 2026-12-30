// Whether a business has prices at all. A school that only lists its books
// shows none and sells nothing online, so the admin doesn't ask for them.
import type { TueelyServerContext } from "../../server/index.js";

/** Prices are used when they're on the site, or charged: with an order, or at the till. */
export async function usesPrices({ site, settings }: Pick<TueelyServerContext, "site" | "settings">): Promise<boolean> {
  return site.has("ordering") || (await settings.get<boolean>("catalog.showPrices")) !== false;
}

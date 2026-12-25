/**
 * Which photos share a row, so that rows come out about as tall as each
 * other and no photo has to be cut: two wide ones, three tall ones, a very
 * wide one by itself. Photos stay in their order.
 */

/** How wide a row should be for its height, all its photos together. */
const BEST = 2.6;
const MOST_IN_ROW = 4;

/** `shapeOf` is a photo's width for its height: 1.5 for a wide one, 0.75 for a tall one. */
export function photoRows<T>(photos: readonly T[], shapeOf: (photo: T) => number): T[][] {
  // The best way to lay out what's left from each photo on, worked out from the end.
  const best: { readonly cost: number; readonly take: number }[] = Array.from({ length: photos.length + 1 }, () => ({ cost: 0, take: 0 }));
  for (let from = photos.length - 1; from >= 0; from--) {
    let width = 0;
    let choice = { cost: Infinity, take: 1 };
    for (let take = 1; take <= Math.min(MOST_IN_ROW, photos.length - from); take++) {
      width += shapeOf(photos[from + take - 1]!);
      const cost = (width - BEST) ** 2 + best[from + take]!.cost;
      // When two ways are as good, the bigger photo comes first.
      if (cost < choice.cost - 0.001) choice = { cost, take };
    }
    best[from] = choice;
  }
  const rows: T[][] = [];
  for (let from = 0; from < photos.length; from += best[from]!.take) rows.push(photos.slice(from, from + best[from]!.take));
  return rows;
}

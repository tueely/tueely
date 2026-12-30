/**
 * What covers and cards are painted with, all from the site's own colours. A
 * shelf of them goes through these in turn, so no two beside or above each
 * other are the same in rows of two, three, four or six.
 */
const TONES = ["tone-brand", "tone-pale", "tone-ink", "tone-middle", "tone-deep"] as const;
export const coverTone = (paint: number): string => TONES[paint % TONES.length]!;
export const isDarkTone = (paint: number): boolean => ["tone-ink", "tone-deep"].includes(coverTone(paint));

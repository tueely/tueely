// Made-up people for sample content. Their numbers are 555-01xx, which are
// set aside for fiction, and their emails are at example.com.
import type { SampleClock } from "./clock.js";

/** The sample restaurant's team. Odile owns the place, so signing in as her takes the owner's own secrets. */
export const ODILE = "Odile Marchetti";
export const TOMAS = "Tomas Reyes-Lund";
export const WREN = "Wren Adeyemi";
export const KIT = "Kit Halvorsen";
export const INES = "Ines Okafor";
export const JULES = "Jules Tremblay";

const NAMES = [
  "Amara Obi", "Dev Malhotra", "Sofia Lindqvist", "Marcus Bell", "Yuki Tanabe", "Elena Petrescu", "Grace Whitfield", "Luca Ferrante", "Hana Kim", "Tunde Bakare",
  "Claire Dubois", "Mateo Rivas", "Priya Nair", "Jonas Weber", "Leila Haddad", "Sam Okonkwo", "Freya Nilsen", "Theo Grant", "Mei Chen", "Andre Baptiste",
  "Nadia Rahman", "Owen Price", "Isla Murray", "Rafael Costa", "Zara Siddiqui", "Ben Carter", "Noemi Varga", "Kofi Mensah", "Ruth Adler", "Dylan Shaw",
  "Ana Moreno", "Victor Lind", "June Park", "Aisha Bello", "Peter Novak", "Tessa Boyd", "Ibrahim Sesay", "Lena Fischer", "Hugo Marsh", "Caro Vidal",
] as const;

export interface SamplePerson {
  readonly name: string;
  readonly phone: string;
  readonly email: string;
}

/** The same customer each time for the same number. */
export function person(index: number): SamplePerson {
  const name = NAMES[index % NAMES.length]!;
  return {
    name,
    phone: `+1416555${String(100 + (index % NAMES.length) * 2).padStart(4, "0")}`,
    email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
  };
}

export const PEOPLE_COUNT = NAMES.length;

/** Someone at random, regulars more often than the rest. */
export const someone = (clock: SampleClock): SamplePerson => person(Math.floor(clock.random() ** 1.6 * NAMES.length));

/** One of a list, by weight. */
export function pick<Entry>(clock: SampleClock, entries: readonly (readonly [Entry, number])[]): Entry {
  let at = clock.random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [entry, weight] of entries) {
    at -= weight;
    if (at < 0) return entry;
  }
  return entries[entries.length - 1]![0];
}

/** One of these answers at random, for a question on a form. */
export const oneOf =
  (...answers: readonly string[]) =>
  (clock: SampleClock): string =>
    answers[Math.floor(clock.random() * answers.length)]!;

const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** Letters and digits that look like a real code, the same each time. */
export const code = (clock: SampleClock, length: number, letters = LETTERS): string => Array.from({ length }, () => letters[Math.floor(clock.random() * letters.length)]).join("");

/** Short codes that never come up twice, for a column that takes each only once. */
export function codes(clock: SampleClock, length: number, letters = LETTERS): () => string {
  const used = new Set<string>();
  return () => {
    let next = code(clock, length, letters);
    while (used.has(next)) next = code(clock, length, letters);
    used.add(next);
    return next;
  };
}

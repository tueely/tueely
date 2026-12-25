/**
 * One person at a time on a page, a post or a form. The editor in the
 * browser holds what it has open and renews that every little while; anyone
 * else who opens it sees who has it, and can take over. Saving checks it
 * once more, so two people never write over each other.
 */
import type { TueelyServerContext } from "./context.js";
import type { Database } from "./database.js";
import { formText } from "./forms.js";
import type { StaffMember } from "./staff.js";

/** How long after it was last seen an open editor still counts. It's renewed every 30 seconds. */
const HOLD_MS = 100_000;

export interface Holder {
  readonly name: string;
  readonly since: string;
  /** Whether it's the same person, in another tab. */
  readonly isYou: boolean;
}

type Person = Pick<StaffMember, "id" | "email" | "name">;
/** Tells people apart who have the same name: by their row on the team page, else by what they signed in with. */
const keyOf = ({ id, email, name }: Person): string => id ?? email ?? name;

/** Something open in an editor, for <EditingLock>. */
export interface Editing {
  /** What it is: "website.page:3f2a…". */
  readonly what: string;
  /** When it was last changed, as this person sees it. Empty when nothing says. */
  readonly seen: string;
}

/**
 * Names what a page of the admin edits. The loader gives it to
 * <EditingLock>, and the action to editingProblem:
 *
 *   editing("website.page", page.id, page.updatedAt)
 */
export function editing(kind: string, id: string, updatedAt = ""): Editing {
  return { what: `${kind}:${id}`.slice(0, 120), seen: updatedAt };
}

/**
 * Holds something for a tab. Gives null when it's theirs, or who has it.
 * `take` takes it from whoever has it. `left` is the name the same tab had
 * on the page it came from: whatever that said last may still be on its way.
 */
export async function holdEditing(db: Database, { what, tab, staff }: { readonly what: string; readonly tab: string; readonly staff: Person }, { take = false, left = "", now = Date.now() }: { readonly take?: boolean; readonly left?: string; readonly now?: number } = {}): Promise<Holder | null> {
  const stamp = new Date(now).toISOString();
  const gone = new Date(now - HOLD_MS).toISOString();
  await db.batch([
    ...(left ? [db.prepare("DELETE FROM core_editing WHERE what = ? AND tab = ?").bind(what, left)] : []),
    db
      .prepare(
        `INSERT INTO core_editing (what, tab, name, staff, seen_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (what) DO UPDATE SET tab = excluded.tab, name = excluded.name, staff = excluded.staff, seen_at = excluded.seen_at
         WHERE core_editing.tab = excluded.tab OR core_editing.seen_at < ?6 OR ?7 = 1`,
      )
      .bind(what, tab, staff.name, keyOf(staff), stamp, gone, take ? 1 : 0),
    db.prepare("DELETE FROM core_editing WHERE seen_at < ?").bind(new Date(now - 86_400_000).toISOString()),
  ]);
  const holder = await db.prepare("SELECT tab, name, staff, seen_at AS since FROM core_editing WHERE what = ?").bind(what).first<{ readonly tab: string; readonly name: string; readonly staff: string; readonly since: string }>();
  return !holder || holder.tab === tab ? null : { name: holder.name, since: holder.since, isYou: holder.staff === keyOf(staff) };
}

/** Lets go of it, when the tab closes or moves on. */
export async function letGoEditing(db: Database, what: string, tab: string): Promise<void> {
  await db.prepare("DELETE FROM core_editing WHERE what = ? AND tab = ?").bind(what, tab).run();
}

/**
 * Whether a form may be saved: null when it may, else what to tell whoever
 * sent it. It may not when someone else has it open now, or changed it
 * since this form was opened. `now` is it as the database has it, from the
 * same editing(…) as the loader's.
 */
export async function editingProblem({ db, site }: TueelyServerContext, form: FormData, { what, seen }: Editing, now = Date.now()): Promise<string | null> {
  const before = formText(form, "editingSeen", 60);
  if (before && seen && before !== seen) return site.t("core.editing.changed");
  // Without scripts there's no tab, and nobody can say it's theirs.
  const tab = formText(form, "editingTab", 60);
  if (!tab) return null;
  const holder = await db.prepare("SELECT tab, name FROM core_editing WHERE what = ? AND seen_at >= ?").bind(what, new Date(now - HOLD_MS).toISOString()).first<{ tab: string; name: string }>();
  return holder && holder.tab !== tab ? site.t("core.editing.lost", { name: holder.name }) : null;
}

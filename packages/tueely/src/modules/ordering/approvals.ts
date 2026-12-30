// A cashier whose role can't give a discount or a refund asks for it, and a
// manager allows it in the admin, on their own phone. Nobody types anything
// secret on a till that everyone uses.
import type { Database, StaffMember } from "../../server/index.js";
import { newId } from "../../server/index.js";

export type ApprovalKind = "discount" | "refund";

export interface ApprovalAsk {
  readonly kind: ApprovalKind;
  /** What it's for: the till's own id for the sale, or the order's. */
  readonly ref: string;
  readonly amountMinor: number;
  readonly detail: string;
}

export interface Approval extends ApprovalAsk {
  readonly id: string;
  readonly askedBy: string;
  readonly createdAt: string;
}

export type ApprovalState = "waiting" | "allowed" | "refused" | "gone";

/** How long a manager has to answer, and the till to use the answer. */
const MINUTES = 30;
const KEEP_DAYS = 2;
const ago = (now: number, minutes: number) => new Date(now - minutes * 60_000).toISOString();

/** Asks a manager. Gives the id to follow it by, or null when what's asked makes no sense. */
export async function askApproval(db: Database, staff: Pick<StaffMember, "name">, ask: ApprovalAsk, now = Date.now()): Promise<string | null> {
  if (!/^[\w-]{8,64}$/.test(ask.ref) || !Number.isInteger(ask.amountMinor) || ask.amountMinor <= 0) return null;
  const id = newId();
  await db.batch([
    // Asking again for the same sale takes the earlier question back.
    db.prepare("DELETE FROM ordering_approvals WHERE (kind = ?1 AND ref = ?2 AND status = 'waiting') OR created_at < ?3").bind(ask.kind, ask.ref, ago(now, KEEP_DAYS * 1440)),
    db
      .prepare("INSERT INTO ordering_approvals (id, kind, ref, amount_minor, detail, asked_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, ask.kind, ask.ref, ask.amountMinor, ask.detail.trim().slice(0, 300), staff.name, new Date(now).toISOString()),
  ]);
  return id;
}

/** How a question stands, for the till that asked it. */
export async function approvalState(db: Database, id: string, now = Date.now()): Promise<{ readonly state: ApprovalState; readonly by: string }> {
  const row = await db.prepare("SELECT status, answered_by, created_at FROM ordering_approvals WHERE id = ?").bind(id).first<{ status: ApprovalState | "used"; answered_by: string | null; created_at: string }>();
  if (!row || row.status === "used" || row.created_at < ago(now, MINUTES)) return { state: "gone", by: "" };
  return { state: row.status, by: row.answered_by ?? "" };
}

/** What's waiting for an answer, oldest first. */
export async function listApprovals(db: Database, now = Date.now()): Promise<Approval[]> {
  const { results } = await db
    .prepare("SELECT id, kind, ref, amount_minor AS amountMinor, detail, asked_by AS askedBy, created_at AS createdAt FROM ordering_approvals WHERE status = 'waiting' AND created_at >= ? ORDER BY created_at, id")
    .bind(ago(now, MINUTES))
    .all<Approval>();
  return results;
}

/** Allows it or not. false when it was answered already, or waited too long. */
export async function answerApproval(db: Database, staff: Pick<StaffMember, "name">, id: string, isAllowed: boolean, now = Date.now()): Promise<boolean> {
  const result = await db
    .prepare("UPDATE ordering_approvals SET status = ?1, answered_by = ?2 WHERE id = ?3 AND status = 'waiting' AND created_at >= ?4")
    .bind(isAllowed ? "allowed" : "refused", staff.name, id, ago(now, MINUTES))
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/**
 * Uses what a manager allowed, once, for exactly what they were asked. Gives
 * who allowed it, or null when nobody did.
 */
export async function spendApproval(db: Database, id: string, { kind, ref, amountMinor }: Omit<ApprovalAsk, "detail">, now = Date.now()): Promise<string | null> {
  const row = await db
    .prepare("UPDATE ordering_approvals SET status = 'used' WHERE id = ?1 AND kind = ?2 AND ref = ?3 AND amount_minor >= ?4 AND status = 'allowed' AND created_at >= ?5 RETURNING answered_by")
    .bind(id, kind, ref, amountMinor, ago(now, MINUTES))
    .first<{ answered_by: string }>();
  return row?.answered_by ?? null;
}

/** Gives it back when what it was for didn't go through. */
export async function returnApproval(db: Database, id: string): Promise<void> {
  await db.prepare("UPDATE ordering_approvals SET status = 'allowed' WHERE id = ? AND status = 'used'").bind(id).run();
}

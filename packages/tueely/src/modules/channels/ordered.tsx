// Rows the owner puts in an order of their own, by dragging or with arrows.
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { moved, useAdminWords, useDragRows } from "../../admin/index.js";
import { IconArrowDown, IconArrowUp, IconButton } from "../../ui/index.js";

/** A move shows at once, and is saved when it's let go: the page's action is sent the intent "order" with their `ids`. */
export function useOrdered<T extends { readonly id: string }>(saved: readonly T[]) {
  const fetcher = useFetcher();
  const [rows, setRows] = useState(saved);
  const [from, setFrom] = useState(saved);
  if (from !== saved) {
    setFrom(saved);
    setRows(saved);
  }
  const latest = useRef(rows);
  latest.current = rows;
  const store = (next: readonly T[]) => void fetcher.submit({ intent: "order", ids: next.map((row) => row.id).join(",") }, { method: "post" });
  const drag = useDragRows((at, to) => setRows((all) => moved(all, at, to)));
  const isDragging = drag.dragging !== null;
  const wasDragging = useRef(false);
  useEffect(() => {
    if (wasDragging.current && !isDragging) store(latest.current);
    wasDragging.current = isDragging;
  });
  const move = (at: number, to: number) => {
    const next = moved(rows, at, to);
    setRows(next);
    store(next);
  };
  return { rows, drag, move };
}

export interface ArrowsProps {
  readonly name: string;
  readonly index: number;
  readonly total: number;
  readonly onMove: (to: number) => void;
  readonly className?: string;
}

export function Arrows({ name, index, total, onMove, className }: ArrowsProps) {
  const word = useAdminWords();
  return (
    <span className={`flex shrink-0 ${className ?? ""}`}>
      <IconButton aria-label={word("core.admin.up", { name })} disabled={index === 0} onClick={() => onMove(index - 1)} className="min-h-9!">
        <IconArrowUp className="size-4" />
      </IconButton>
      <IconButton aria-label={word("core.admin.down", { name })} disabled={index === total - 1} onClick={() => onMove(index + 1)} className="min-h-9!">
        <IconArrowDown className="size-4" />
      </IconButton>
    </span>
  );
}

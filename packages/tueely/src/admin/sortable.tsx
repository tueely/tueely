// Dragging a row of a list to another place, by its handle. The buttons that
// move it one place stay beside it: a finger or a keyboard can't drag.
import { useState, type ComponentProps, type DragEvent } from "react";
import { IconGrip } from "../ui/index.js";
import { useIsLocked } from "./locked.js";

/** Moves one entry of a list from one place to another. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

/**
 * Give `row(index)` to each row and `handle(index)` to the <DragHandle> in
 * it. `onMove` is called as the row passes each of the others.
 */
export function useDragRows(onMove: (from: number, to: number) => void) {
  const [dragging, setDragging] = useState<number | null>(null);
  const isLocked = useIsLocked();
  return {
    dragging,
    handle: (index: number): ComponentProps<"span"> => ({
      draggable: !isLocked,
      onDragStart: (event: DragEvent<HTMLElement>) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", "");
        const row = event.currentTarget.closest("li");
        if (row) event.dataTransfer.setDragImage(row, 12, 20);
        setDragging(index);
      },
      onDragEnd: () => setDragging(null),
    }),
    row: (index: number): ComponentProps<"li"> => ({
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (dragging === null) return;
        event.preventDefault();
        if (index === dragging) return;
        // Past the middle of the other row, or a tall one would swap back and forth.
        const box = event.currentTarget.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        if (dragging < index ? event.clientY < middle : event.clientY > middle) return;
        onMove(dragging, index);
        setDragging(index);
      },
      onDrop: (event: DragEvent<HTMLElement>) => event.preventDefault(),
    }),
  };
}

/** What a mouse takes hold of. Hidden from the others, who have the buttons. */
export function DragHandle({ title, ...props }: { readonly title: string } & Omit<ComponentProps<"span">, "className" | "title">) {
  return (
    <span aria-hidden="true" title={title} {...props} className="grid h-10 w-6 shrink-0 cursor-grab place-items-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing pointer-coarse:hidden">
      <IconGrip className="size-4.5" />
    </span>
  );
}

// A list inside something bigger, such as the ways to pay on one page: rows
// to add, arrange, switch off and open. The page around it holds them all
// and saves them together: see JsonField.
import { useState, type ReactNode } from "react";
import { IconArrowDown, IconArrowUp, IconButton, IconChevronDown, IconTrash, type IconComponent } from "../ui/index.js";
import { OpenButton } from "./locked.js";
import { fillWords, useAdminWords } from "./parts.js";
import { DragHandle, moved, useDragRows } from "./sortable.js";

export interface EditedRow {
  readonly id: string;
  /** With a switch in front of it when it has this. */
  readonly on?: boolean;
}

export interface RowsEditorProps<Row extends EditedRow> {
  readonly rows: readonly Row[];
  readonly onChange: (rows: Row[]) => void;
  /** Its name, for its buttons, and what a row that opens says while it's closed. */
  readonly name: (row: Row, index: number) => string;
  /** Beside the name of a row that opens. */
  readonly about?: (row: Row) => ReactNode;
  readonly icon?: (row: Row) => IconComponent;
  /** The fields. In a row that opens they're under it; otherwise they are the row. */
  readonly children: (row: Row, change: (next: Partial<Row>) => void) => ReactNode;
  readonly opens?: boolean;
  /** The row that's open, when the page decides: one just added, or with something wrong. */
  readonly open?: string | null;
  readonly onOpen?: (id: string | null) => void;
}

/** Something short that no other row has. */
export const newRowId = () => Math.random().toString(36).slice(2, 10).padEnd(6, "0");

export function RowsEditor<Row extends EditedRow>({ rows, onChange, name, about, icon, children, opens = false, open, onOpen }: RowsEditorProps<Row>) {
  const word = useAdminWords();
  const [own, setOwn] = useState<string | null>(null);
  const isOpen = (id: string) => (open === undefined ? own : open) === id;
  const setOpen = (id: string | null) => {
    setOwn(id);
    onOpen?.(id);
  };
  const move = (from: number, to: number) => onChange(moved(rows, from, to));
  const drag = useDragRows(move);
  const change = (id: string, next: Partial<Row>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  if (rows.length === 0) return null;
  return (
    <ol>
      {rows.map((row, index) => {
        const title = name(row, index);
        const Icon = icon?.(row);
        const fields = children(row, (next) => change(row.id, next));
        const remove = (
          <IconButton aria-label={`${word("core.admin.remove")}: ${title}`} onClick={() => onChange(rows.filter((other) => other.id !== row.id))} className="min-h-9!">
            <IconTrash className="size-4" />
          </IconButton>
        );
        return (
          <li key={row.id} {...drag.row(index)} className={`border-b border-border last:border-0 ${drag.dragging === index ? "opacity-40" : ""}`}>
            <div className={`flex gap-1.5 pl-2 pr-2 sm:pl-3 ${opens ? "items-center hover:bg-muted/50" : "items-start py-3 max-sm:flex-wrap"}`}>
              <span className={opens ? "contents" : "contents max-sm:hidden"}>
                <DragHandle title={word("core.admin.drag")} {...drag.handle(index)} />
              </span>
              {row.on === undefined ? null : (
                <input
                  type="checkbox"
                  role="switch"
                  checked={row.on}
                  onChange={(event) => change(row.id, { on: event.target.checked } as unknown as Partial<Row>)}
                  aria-label={fillWords(word("core.admin.show"), { name: title })}
                  className="switch-box mx-1.5"
                />
              )}
              {opens ? (
                <OpenButton isOpen={isOpen(row.id)} onPress={() => setOpen(isOpen(row.id) ? null : row.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-1.5 text-left">
                  {Icon ? <Icon className="size-4.5 shrink-0 text-muted-foreground" /> : null}
                  <span className={`min-w-0 flex-1 ${row.on === false ? "text-muted-foreground" : ""}`}>
                    <span className="line-clamp-2 font-medium leading-snug">{title}</span>
                    {about ? <span className="line-clamp-2 text-sm leading-snug text-muted-foreground">{about(row)}</span> : null}
                  </span>
                  <IconChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen(row.id) ? "rotate-180" : ""}`} />
                </OpenButton>
              ) : (
                <div className="min-w-0 flex-1 max-sm:basis-full max-sm:px-2">{fields}</div>
              )}
              <span className={`flex shrink-0 ${opens ? "" : "max-sm:ml-auto"}`}>
                <IconButton aria-label={word("core.admin.up", { name: title })} disabled={index === 0} onClick={() => move(index, index - 1)} className="min-h-9!">
                  <IconArrowUp className="size-4" />
                </IconButton>
                <IconButton aria-label={word("core.admin.down", { name: title })} disabled={index === rows.length - 1} onClick={() => move(index, index + 1)} className="min-h-9!">
                  <IconArrowDown className="size-4" />
                </IconButton>
                {opens ? null : remove}
              </span>
            </div>
            {opens && isOpen(row.id) ? (
              <div className="grid gap-5 border-t border-border bg-muted/40 px-5 py-6 sm:px-6">
                {fields}
                <p className="flex justify-end border-t border-border pt-3">{remove}</p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

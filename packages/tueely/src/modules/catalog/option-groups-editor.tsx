// The choices editor on the item page: groups such as "Size", each with its
// choices. It keeps its state in the browser and sends it as JSON in one
// hidden field, so the server reads and checks the whole thing at once.
import { useState } from "react";
import { Button, Checkbox, Field, IconButton, IconClose, IconPlus, IconTrash, Input } from "../../ui/index.js";

export interface EditorOption {
  id: string | null;
  name: string;
  price: string;
  isDefault: boolean;
  isAvailable: boolean;
}

export interface EditorGroup {
  id: string | null;
  name: string;
  min: number;
  max: number;
  options: EditorOption[];
}

export interface OptionGroupsEditorWords {
  readonly group: string;
  readonly min: string;
  readonly max: string;
  readonly choice: string;
  /** null for a business without prices: then a choice has none to fill in. */
  readonly price: string | null;
  readonly default: string;
  readonly available: string;
  readonly addGroup: string;
  readonly addChoice: string;
  readonly removeGroup: string;
  readonly removeChoice: string;
}

const blankOption = (): EditorOption => ({ id: null, name: "", price: "", isDefault: false, isAvailable: true });

export function OptionGroupsEditor({ initial, words }: { initial: EditorGroup[]; words: OptionGroupsEditorWords }) {
  const [groups, setGroups] = useState<EditorGroup[]>(initial);
  const change = (index: number, update: (group: EditorGroup) => EditorGroup) =>
    setGroups((current) => current.map((group, i) => (i === index ? update(group) : group)));

  const columns = `sm:grid sm:items-center sm:gap-x-3 ${words.price === null ? "sm:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_2.75rem]" : "sm:grid-cols-[minmax(0,1fr)_7rem_6.5rem_5.5rem_2.75rem]"}`;
  return (
    <div className="grid gap-4">
      <input type="hidden" name="groups" value={JSON.stringify(groups)} />
      {groups.map((group, groupIndex) => (
        <fieldset key={groupIndex} className="min-w-0 rounded-[0.75rem] border border-border">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-3 rounded-t-[0.6875rem] border-b border-border bg-muted/60 p-4 sm:grid-cols-[minmax(0,1fr)_7rem_7rem_2.75rem]">
            <Field label={words.group} className="col-span-3 sm:col-span-1">
              {(ids) => <Input {...ids} value={group.name} maxLength={80} onChange={(event) => change(groupIndex, (g) => ({ ...g, name: event.target.value }))} />}
            </Field>
            <Field label={words.min}>{(ids) => <Input {...ids} type="number" min={0} value={group.min} onChange={(event) => change(groupIndex, (g) => ({ ...g, min: Number(event.target.value) }))} />}</Field>
            <Field label={words.max}>{(ids) => <Input {...ids} type="number" min={1} value={group.max} onChange={(event) => change(groupIndex, (g) => ({ ...g, max: Number(event.target.value) }))} />}</Field>
            <IconButton aria-label={`${words.removeGroup}${group.name ? `: ${group.name}` : ""}`} title={words.removeGroup} onClick={() => setGroups((current) => current.filter((_, i) => i !== groupIndex))}>
              <IconTrash className="size-4.5" />
            </IconButton>
          </div>
          <div aria-hidden="true" className={`hidden px-4 pt-3 text-[0.8125rem] font-semibold text-muted-foreground ${columns}`}>
            <span>{words.choice}</span>
            {words.price === null ? null : <span>{words.price}</span>}
            <span>{words.default}</span>
            <span>{words.available}</span>
          </div>
          <ul className="grid gap-3 p-4 sm:gap-2 sm:pt-2">
            {group.options.map((option, optionIndex) => {
              const setOption = (update: Partial<EditorOption>) => change(groupIndex, (g) => ({ ...g, options: g.options.map((o, i) => (i === optionIndex ? { ...o, ...update } : o)) }));
              const name = option.name || words.choice;
              return (
                <li key={optionIndex} className={`grid ${words.price === null ? "" : "grid-cols-[minmax(0,1fr)_6.5rem]"} items-center gap-2 max-sm:border-b max-sm:border-border max-sm:pb-3 max-sm:last:border-0 max-sm:last:pb-0 ${columns}`}>
                  <Input aria-label={words.choice} value={option.name} maxLength={80} onChange={(event) => setOption({ name: event.target.value })} />
                  {words.price === null ? null : (
                    <Input aria-label={`${words.price}, ${name}`} placeholder="0.00" inputMode="decimal" value={option.price} onChange={(event) => setOption({ price: event.target.value })} className="type-figures" />
                  )}
                  <span className="col-span-full flex items-center gap-3 whitespace-nowrap sm:contents">
                    <Checkbox label={<span className="sm:sr-only">{words.default}</span>} checked={option.isDefault} onChange={(event) => setOption({ isDefault: event.target.checked })} />
                    <Checkbox label={<span className="sm:sr-only">{words.available}</span>} checked={option.isAvailable} onChange={(event) => setOption({ isAvailable: event.target.checked })} />
                    <IconButton aria-label={`${words.removeChoice}, ${name}`} title={words.removeChoice} className="max-sm:ml-auto" onClick={() => change(groupIndex, (g) => ({ ...g, options: g.options.filter((_, i) => i !== optionIndex) }))}>
                      <IconClose className="size-4.5" />
                    </IconButton>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="px-4 pb-4">
            <Button type="button" tone="ghost" size="sm" className="-ml-3" onClick={() => change(groupIndex, (g) => ({ ...g, options: [...g.options, blankOption()] }))}>
              <IconPlus className="size-4" />
              {words.addChoice}
            </Button>
          </div>
        </fieldset>
      ))}
      <Button type="button" tone="secondary" className="w-fit" onClick={() => setGroups((current) => [...current, { id: null, name: "", min: 0, max: 1, options: [blankOption()] }])}>
        <IconPlus className="size-4.5" />
        {words.addGroup}
      </Button>
    </div>
  );
}

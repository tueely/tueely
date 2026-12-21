// The choices editor on the item page: groups such as "Size", each with its
// choices. It keeps its state in the browser and sends it as JSON in one
// hidden field, so the server reads and checks the whole thing at once.
import { useState } from "react";
import { Button, Checkbox, Input } from "../../ui/index.js";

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
  readonly price: string;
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

  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name="groups" value={JSON.stringify(groups)} />
      {groups.map((group, groupIndex) => (
        <fieldset key={groupIndex} className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_6rem_6rem_auto] sm:items-end">
            <label className="flex flex-col gap-1 text-sm font-medium">
              {words.group}
              <Input value={group.name} maxLength={80} onChange={(event) => change(groupIndex, (g) => ({ ...g, name: event.target.value }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {words.min}
              <Input type="number" min={0} value={group.min} onChange={(event) => change(groupIndex, (g) => ({ ...g, min: Number(event.target.value) }))} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {words.max}
              <Input type="number" min={1} value={group.max} onChange={(event) => change(groupIndex, (g) => ({ ...g, max: Number(event.target.value) }))} />
            </label>
            <Button type="button" tone="ghost" size="sm" onClick={() => setGroups((current) => current.filter((_, i) => i !== groupIndex))}>
              {words.removeGroup}
            </Button>
          </div>
          <ul className="flex flex-col gap-2">
            {group.options.map((option, optionIndex) => {
              const setOption = (update: Partial<EditorOption>) =>
                change(groupIndex, (g) => ({ ...g, options: g.options.map((o, i) => (i === optionIndex ? { ...o, ...update } : o)) }));
              return (
                <li key={optionIndex} className="grid gap-2 sm:grid-cols-[1fr_7rem_auto_auto_auto] sm:items-center">
                  <Input aria-label={words.choice} placeholder={words.choice} value={option.name} maxLength={80} onChange={(event) => setOption({ name: event.target.value })} />
                  <Input aria-label={words.price} placeholder="0.00" inputMode="decimal" value={option.price} onChange={(event) => setOption({ price: event.target.value })} />
                  <Checkbox label={words.default} checked={option.isDefault} onChange={(event) => setOption({ isDefault: event.target.checked })} />
                  <Checkbox label={words.available} checked={option.isAvailable} onChange={(event) => setOption({ isAvailable: event.target.checked })} />
                  <Button
                    type="button"
                    tone="ghost"
                    size="sm"
                    onClick={() => change(groupIndex, (g) => ({ ...g, options: g.options.filter((_, i) => i !== optionIndex) }))}
                  >
                    {words.removeChoice}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Button type="button" tone="secondary" size="sm" className="w-fit" onClick={() => change(groupIndex, (g) => ({ ...g, options: [...g.options, blankOption()] }))}>
            {words.addChoice}
          </Button>
        </fieldset>
      ))}
      <Button
        type="button"
        tone="secondary"
        className="w-fit"
        onClick={() => setGroups((current) => [...current, { id: null, name: "", min: 0, max: 1, options: [blankOption()] }])}
      >
        {words.addGroup}
      </Button>
    </div>
  );
}

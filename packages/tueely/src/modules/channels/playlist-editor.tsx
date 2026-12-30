// Playlists in the admin: the ones a page has, and one of them with what's in
// it. What each does is in lists.ts.
import { useDeferredValue, useState, type ReactNode } from "react";
import { Form, Link, useFetcher } from "react-router";
import { ActionButton, AdminSection, DragHandle, fillWords, MoveButtons, PhotoField, useAdminWords } from "../../admin/index.js";
import { searchable } from "../../core/index.js";
import { Badge, Button, Checkbox, Field, IconButton, IconChevronDown, IconClose, IconSearch, Input, Select, Switch, TextArea } from "../../ui/index.js";
import { SHOWN, SORTS } from "./kinds.js";
import { Arrows, useOrdered } from "./ordered.js";
import type { ChannelPage } from "./posts.js";
import { Cover, type CoverView } from "./ui.js";

type Words = Readonly<Record<string, string>>;

export interface PlaylistRow extends CoverView {
  readonly id: string;
  readonly href: string;
  readonly size: string;
  /** "Hidden", when it is. */
  readonly shown: string | null;
}

/** How many are listed before somebody asks for them all: what's posted is below them. */
const FIRST = 6;

export interface PlaylistsCardProps {
  readonly lists: readonly PlaylistRow[];
  /** Whether the page makes them by itself. */
  readonly makes: boolean;
  readonly error?: string | undefined;
  readonly words: Words;
}

/** A page's playlists, in the order the site has them, with a way to add one and to have them make themselves. */
export function PlaylistsCard({ lists, makes, error, words: w }: PlaylistsCardProps) {
  const fetcher = useFetcher();
  const [isWhole, setWhole] = useState(lists.length <= FIRST + 1);
  const isOn = fetcher.formData ? fetcher.formData.get("on") === "1" : makes;
  const rows = isWhole ? lists : lists.slice(0, FIRST);
  return (
    <AdminSection title={w["channels.admin.lists"]!} description={w["channels.admin.listsAbout"]} flush>
      {rows.length > 0 ? (
        <ul>
          {rows.map((list, index) => (
            <li key={list.id} className="group relative flex items-center gap-3.5 border-b border-border py-2 pl-5 pr-3 hover:bg-muted/50 sm:pl-6">
              <Cover of={list} className="w-11 shrink-0 rounded-[min(var(--radius-control),0.625rem)]!" />
              <span className="min-w-0 flex-1">
                <Link to={list.href} dir="auto" className="line-clamp-2 font-medium leading-snug underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {list.title}
                </Link>
                <span className="block text-sm text-muted-foreground">{list.size || w["channels.admin.listEmpty"]}</span>
              </span>
              {list.shown ? <Badge>{list.shown}</Badge> : null}
              <span className="relative z-10">
                <MoveButtons id={list.id} name={list.title} first={index === 0} last={index === lists.length - 1} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {isWhole ? null : (
        <button type="button" onClick={() => setWhole(true)} className="flex min-h-12 w-full cursor-pointer items-center gap-2 border-b border-border px-5 text-[0.9375rem] font-semibold text-link hover:bg-muted/50 sm:px-6">
          {fillWords(w["channels.allPlaylists"]!, { count: lists.length })}
          <IconChevronDown className="size-4" />
        </button>
      )}
      <div className="grid gap-6 px-5 py-6 sm:px-6">
        <Form method="post" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-3">
          <input type="hidden" name="intent" value="list" />
          <Field label={w["channels.admin.listName"]!} hint={w["channels.admin.listNameHint"]!} {...(error ? { error } : {})}>
            {(ids) => <Input {...ids} name="title" required maxLength={120} dir="auto" />}
          </Field>
          <Button type="submit" tone="secondary" className="sm:mt-7">
            {w["channels.admin.add"]}
          </Button>
        </Form>
        <Switch
          label={w["channels.admin.makes"]!}
          hint={w["channels.admin.makesHint"]!}
          checked={isOn}
          onChange={(event) => void fetcher.submit({ intent: "makes", on: event.target.checked ? "1" : "0" }, { method: "post" })}
          className="max-w-xl border-t border-border pt-5"
        />
      </div>
    </AdminSection>
  );
}

export interface ListedRow {
  readonly id: string;
  readonly name: string;
  readonly about: string;
}

export interface PlaylistEditorProps {
  readonly list: ChannelPage;
  readonly rows: readonly ListedRow[];
  /** What else there is on its page. */
  readonly others: readonly ListedRow[];
  /** The id of the form with what it says about itself. */
  readonly form: string;
  readonly errorFor: (field: string) => { readonly error?: string };
  readonly words: Words;
}

/** What's in a playlist, what else could be, and what it says about itself. */
export function PlaylistEditor({ list, rows, others, form, errorFor, words: w }: PlaylistEditorProps) {
  const word = useAdminWords();
  const page = list.parent?.title ?? "";
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="grid gap-6">
        <AdminSection title={w["channels.admin.listed"]!} flush>
          {rows.length === 0 ? <p className="px-5 py-5 text-[0.9375rem] text-muted-foreground sm:px-6">{w["channels.admin.listedNone"]}</p> : <Listed rows={rows} canMove={list.sort === "order"} words={w} />}
        </AdminSection>
        {others.length > 0 ? <Picker key={others.length} rows={others} about={fillWords(w["channels.admin.putInAbout"]!, { page })} words={w} /> : null}
      </div>
      <div className="grid gap-6">
        <AdminSection title={w["channels.admin.listDetails"]!}>
          <Form method="post" encType="multipart/form-data" id={form} className="grid gap-5">
            <Field label={w["channels.field.title"]!} {...errorFor("title")}>
              {(ids) => <Input {...ids} name="title" defaultValue={list.title} required maxLength={120} dir="auto" />}
            </Field>
            <Field label={w["channels.field.names"]!} hint={w["channels.field.namesHint"]!}>
              {(ids) => <TextArea {...ids} name="names" defaultValue={list.names.join("\n")} maxLength={2000} rows={3} dir="auto" />}
            </Field>
            <Field label={w["channels.field.text"]!}>{(ids) => <TextArea {...ids} name="text" defaultValue={list.text} maxLength={2000} rows={3} dir="auto" />}</Field>
            <PhotoField name="image" label={w["channels.field.picture"]!} hint={w["channels.field.pictureHint"]!} current={list.imageUrl} shape="aspect-square" {...errorFor("picture")} />
            <Field label={w["channels.field.alt"]!}>{(ids) => <Input {...ids} name="imageAlt" defaultValue={list.imageAlt} maxLength={300} />}</Field>
            <Chosen name="shown" label={w["channels.field.shown"]!} value={list.own.shown} options={SHOWN.map((value) => [value, w[`channels.field.shown.${value}`]!])} />
            <Chosen name="sort" label={w["channels.field.sort"]!} value={list.sort} options={SORTS.map((value) => [value, w[`channels.field.sort.${value}`]!])} />
            <Field label={w["channels.field.credit"]!} hint={fillWords(w["channels.field.creditList"]!, { page })}>
              {(ids) => <Input {...ids} name="credit" defaultValue={list.own.credit} maxLength={120} dir="auto" />}
            </Field>
            <Field label={w["channels.field.slug"]!}>{(ids) => <Input {...ids} name="slug" defaultValue={list.slug} maxLength={60} />}</Field>
            <p>
              <Button type="submit">{word("core.admin.save")}</Button>
            </p>
          </Form>
        </AdminSection>
        <div>
          <ActionButton tone="ghost" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["channels.admin.listDeleteConfirm"]!, { name: list.title, page })}>
            {w["channels.admin.listDelete"]}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

/** A choice from a few. */
export function Chosen({ name, label, value, options }: { readonly name: string; readonly label: string; readonly value: string; readonly options: readonly (readonly [value: string, label: string])[] }): ReactNode {
  return (
    <Field label={label}>
      {(ids) => (
        <Select {...ids} name={name} defaultValue={value}>
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function Listed({ rows: saved, canMove, words: w }: { readonly rows: readonly ListedRow[]; readonly canMove: boolean; readonly words: Words }) {
  const word = useAdminWords();
  const { rows, drag, move } = useOrdered(saved);
  return (
    <ol>
      {rows.map((row, index) => (
        <li key={row.id} {...(canMove ? drag.row(index) : {})} className={`flex min-h-14 items-center gap-2 border-b border-border py-2 pr-3 last:border-0 ${canMove ? "pl-2 sm:pl-3" : "pl-5 sm:pl-6"} ${drag.dragging === index ? "opacity-40" : ""}`}>
          {canMove ? <DragHandle title={word("core.admin.drag")} {...drag.handle(index)} /> : null}
          <RowText {...row} />
          {canMove ? <Arrows name={row.name} index={index} total={rows.length} onMove={(to) => move(index, to)} /> : null}
          <Form method="post" preventScrollReset className="contents">
            <input type="hidden" name="intent" value="out" />
            <input type="hidden" name="id" value={row.id} />
            <IconButton type="submit" aria-label={fillWords(w["channels.admin.takeOut"]!, { name: row.name })} title={w["channels.admin.takeOutShort"]} className="min-h-9!">
              <IconClose className="size-4" />
            </IconButton>
          </Form>
        </li>
      ))}
    </ol>
  );
}

const RowText = ({ name, about }: ListedRow) => (
  <span className="min-w-0 flex-1">
    <span className="line-clamp-2 font-medium leading-snug" dir="auto">
      {name}
    </span>
    <span className="block truncate text-sm text-muted-foreground">{about}</span>
  </span>
);

/** The page's other recordings, to choose some of. */
function Picker({ rows, about, words: w }: { readonly rows: readonly ListedRow[]; readonly about: string; readonly words: Words }) {
  const [typed, setTyped] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const wanted = searchable(useDeferredValue(typed).trim());
  const choose = (id: string, isIn: boolean) =>
    setChosen((before) => {
      const next = new Set(before);
      if (isIn) next.add(id);
      else next.delete(id);
      return next;
    });
  return (
    <AdminSection title={w["channels.admin.putIn"]!} description={about} flush>
      <div className="px-5 py-4 sm:px-6">
        <div className="relative">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} aria-label={w["channels.admin.putInFind"]} placeholder={w["channels.admin.putInFind"]} className="pl-11!" />
        </div>
      </div>
      <Form method="post" preventScrollReset>
        <input type="hidden" name="intent" value="in" />
        <input type="hidden" name="ids" value={[...chosen].join(",")} />
        <ul className="max-h-[26rem] overflow-y-auto border-y border-border">
          {rows
            .filter((row) => !wanted || searchable(`${row.name} ${row.about}`).includes(wanted))
            .map((row) => (
              <li key={row.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                <Checkbox checked={chosen.has(row.id)} onChange={(event) => choose(row.id, event.target.checked)} label={row.name} hint={row.about} className="px-5 py-3 sm:px-6" />
              </li>
            ))}
        </ul>
        <p className="px-5 py-4 sm:px-6">
          <Button type="submit" tone="secondary" disabled={chosen.size === 0}>
            {w["channels.admin.putInGo"]} {chosen.size > 0 ? <span className="type-figures">({chosen.size})</span> : null}
          </Button>
        </p>
      </Form>
    </AdminSection>
  );
}

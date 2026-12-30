// When a channel is live every week: what was read from its program, to look
// over, put right, or write here in the first place. Mostly there's nothing to
// do about it, so each one is a line that opens to be changed. It's part of
// the page's own form, and saved with it.
import { useState } from "react";
import { ActionButton, AdminSection, JsonField, newRowId, useAdminWords } from "../../admin/index.js";
import { Button, buttonClass, Field, IconButton, IconExternalLink, IconPlus, IconTrash, Input, Select, Switch } from "../../ui/index.js";
import type { ProgramTime } from "./program.js";

export interface TimesView {
  readonly times: readonly ProgramTime[];
  /** Where they come from, or how to have some. */
  readonly about: string;
  /** They were written here, and there's a program on the channel to go by instead. */
  readonly canFollow: boolean;
  readonly from: string;
  readonly showsNews: boolean;
  /** What's shown with them now. */
  readonly news: { readonly id: string; readonly when: string; readonly text: string } | null;
  /** There hasn't been a session for a while, so they're shown as the usual times. */
  readonly since: string | null;
  /** The page they're on. */
  readonly href: string | null;
  /** The days of the week, from Monday. */
  readonly days: readonly string[];
  /** Each one's time as it's written on the site: "8:30 p.m." */
  readonly said: readonly string[];
}

export interface TimesCardProps extends TimesView {
  /** The id of the page's form. */
  readonly form: string;
  readonly error?: string | undefined;
  readonly words: Readonly<Record<string, string>>;
}

export function TimesCard({ times, about, canFollow, from, showsNews, news, since, href, days, said, form, error, words: w }: TimesCardProps) {
  const word = useAdminWords();
  const [rows, setRows] = useState(() => times.map((time, index) => ({ ...time, id: newRowId(), said: said[index]!, isOpen: false })));
  const change = (id: string, next: Partial<ProgramTime & { readonly isOpen: boolean }>) => setRows(rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  const add = () => setRows([...rows, { weekday: rows.at(-1)?.weekday ?? 0, startsAt: rows.at(-1)?.startsAt ?? "", title: "", text: "", id: newRowId(), said: "", isOpen: true }]);
  const isEmpty = rows.length === 0 && times.length === 0;
  return (
    <AdminSection
      title={w["channels.times.title"]!}
      description={about}
      flush
      actions={
        canFollow ? (
          <ActionButton tone="secondary" size="sm" fields={{ intent: "follow" }}>
            {w["channels.times.follow"]}
          </ActionButton>
        ) : href ? (
          <a href={href} className={buttonClass("secondary", "sm")}>
            <IconExternalLink className="size-4" />
            {w["channels.times.see"]}
          </a>
        ) : undefined
      }
    >
      <JsonField name="times" value={rows.map(({ weekday, startsAt, title, text }) => ({ weekday, startsAt, title, text }))} form={form} />
      {since || news ? (
        <div className="grid gap-3 border-b border-border bg-muted/50 px-5 py-4 text-[0.9375rem] sm:px-6">
          {since ? <p className="leading-relaxed">{since}</p> : null}
          {news ? (
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <div className="min-w-0 max-w-xl">
                <p className="font-semibold">{news.when}</p>
                <p className="mt-0.5 line-clamp-3 leading-relaxed" dir="auto">
                  {news.text}
                </p>
              </div>
              <ActionButton tone="ghost" size="sm" fields={{ intent: "news", id: news.id }}>
                {w["channels.times.newsOff"]}
              </ActionButton>
            </div>
          ) : null}
        </div>
      ) : null}
      {rows.length > 0 ? (
        <ol className="@container">
          {rows.map((row) => {
            const name = row.title || days[row.weekday]!;
            return !row.isOpen ? (
              <li key={row.id} className="relative flex items-start gap-4 border-b border-border py-3.5 pl-5 pr-3 hover:bg-muted/50 sm:pl-6 sm:pr-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted-foreground">
                    {days[row.weekday]} {row.said}
                  </p>
                  <p className="mt-0.5 font-semibold leading-snug" dir="auto">
                    {row.title}
                  </p>
                  {row.text ? (
                    <p className="mt-0.5 text-sm leading-snug text-muted-foreground" dir="auto">
                      {row.text}
                    </p>
                  ) : null}
                </div>
                <Button type="button" tone="ghost" size="sm" onClick={() => change(row.id, { isOpen: true })} aria-label={`${w["channels.times.edit"]}: ${name}`} className="after:absolute after:inset-0">
                  {w["channels.times.edit"]}
                </Button>
              </li>
            ) : (
              <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-3 border-b border-border py-4 pl-5 pr-3 sm:pl-6 sm:pr-4 @2xl:grid-cols-[9.5rem_8.5rem_minmax(0,1fr)_auto]">
                <Select aria-label={`${w["channels.times.day"]}: ${name}`} value={row.weekday} onChange={(event) => change(row.id, { weekday: Number(event.target.value) })}>
                  {days.map((day, index) => (
                    <option key={day} value={index}>
                      {day}
                    </option>
                  ))}
                </Select>
                <Input type="time" required form={form} aria-label={`${w["channels.times.time"]}: ${name}`} value={row.startsAt} onChange={(event) => change(row.id, { startsAt: event.target.value })} />
                <div className="order-last col-span-3 grid gap-2 pr-2 @2xl:order-none @2xl:col-span-1 @2xl:pr-0">
                  <Input required form={form} aria-label={w["channels.times.name"]} placeholder={w["channels.times.name"]} value={row.title} maxLength={160} dir="auto" onChange={(event) => change(row.id, { title: event.target.value })} />
                  <Input form={form} aria-label={`${w["channels.times.text"]}: ${name}`} placeholder={w["channels.times.text"]} value={row.text} maxLength={300} dir="auto" onChange={(event) => change(row.id, { text: event.target.value })} />
                </div>
                <IconButton aria-label={`${word("core.admin.remove")}: ${name}`} onClick={() => setRows(rows.filter((other) => other.id !== row.id))}>
                  <IconTrash className="size-4" />
                </IconButton>
              </li>
            );
          })}
        </ol>
      ) : null}
      <div className="grid gap-6 px-5 py-5 sm:px-6">
        {error ? (
          <p role="alert" className="font-semibold text-danger">
            {error}
          </p>
        ) : null}
        <p>
          <Button type="button" tone="secondary" onClick={add}>
            <IconPlus className="size-4.5" />
            {w["channels.times.add"]}
          </Button>
        </p>
        {isEmpty ? null : (
          <>
            <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
              <Field label={w["channels.times.from"]!} hint={w["channels.times.fromHint"]!}>
                {(ids) => <Input {...ids} type="date" name="timesFrom" form={form} defaultValue={from} className="max-w-52" />}
              </Field>
              <Switch name="showsNews" value="1" form={form} label={w["channels.times.news"]!} hint={w["channels.times.newsHint"]!} defaultChecked={showsNews} />
            </div>
            <p>
              <Button type="submit" form={form}>
                {word("core.admin.save")}
              </Button>
            </p>
          </>
        )}
      </div>
    </AdminSection>
  );
}

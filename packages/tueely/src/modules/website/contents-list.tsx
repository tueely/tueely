// What a page shows that isn't written on it, each with a way to change it:
// a person and a question open over the page, a program or a post in its own
// editor, which leads back here.
import { useState } from "react";
import { useFetcher } from "react-router";
import { PartOfLink, useAdminWords } from "../../admin/index.js";
import { Badge, Button, buttonClass, IconArrowDown, IconArrowUp, IconButton, IconWrite, IconPlus, Photo } from "../../ui/index.js";
import { FaqDialog, PersonDialog } from "./entry-forms.js";
import type { SectionContents } from "./section-contents.js";
import type { SectionSources } from "./section-sources.js";
import type { Faq, Person } from "./server.js";

/** Drawn on the page someone comes back to: its title, and the place on it. */
export interface CameFrom {
  readonly title: string;
  readonly at?: string;
}

export interface ContentsListProps {
  readonly contents: SectionContents;
  readonly sources: SectionSources;
  readonly from: CameFrom;
  /** After something in it changed. */
  readonly onChanged?: (() => void) | undefined;
}

export function ContentsList({ contents, sources, from, onChanged }: ContentsListProps) {
  const { words: w } = sources;
  // The one that's open, or "new".
  const [open, setOpen] = useState<string | null>(null);
  const done = () => {
    setOpen(null);
    onChanged?.();
  };
  const dialog = { onClose: () => setOpen(null), onSaved: done, words: w };
  const isHere = contents.of !== "entries";
  const address = contents.of === "people" ? sources.people : sources.faqs;
  const rows: readonly Row[] =
    contents.of === "people"
      ? contents.people.map((person) => ({ id: person.id, name: person.name, detail: [person.role, contents.team ? "" : person.team].filter(Boolean).join(", "), photo: person.imageUrl, isShown: person.isVisible, href: null, hasPhoto: true }))
      : contents.of === "faqs"
        ? contents.faqs.map((faq) => ({ id: faq.id, name: faq.question, detail: "", photo: null, isShown: faq.isVisible, href: null, hasPhoto: false }))
        : contents.entries.map((entry) => ({ ...entry, isShown: true, hasPhoto: contents.entries.some((other) => other.photo !== null) }));

  return (
    <div>
      {rows.length > 0 ? (
        <ul>
          {rows.map((row, index) => (
            <li key={row.id} className="flex items-center gap-3 border-b border-border py-2.5 pl-5 pr-3 last:border-0 sm:pl-6 sm:pr-4">
              {row.hasPhoto ? <Photo src={row.photo} alt="" name={row.name} className="size-11 shrink-0 rounded-[min(var(--radius-photo),0.625rem)]" /> : null}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="line-clamp-2 font-medium leading-snug">{row.name}</span>
                  {row.isShown ? null : <Badge>{w["website.contents.hidden"]}</Badge>}
                </span>
                {row.detail ? <span className="block truncate text-sm text-muted-foreground">{row.detail}</span> : null}
              </span>
              {isHere && rows.length > 1 ? <Moves id={row.id} name={row.name} before={rows[index - 1]?.id} after={rows[index + 1]?.id} address={address} onMoved={onChanged} /> : null}
              {row.href === null ? (
                <Button type="button" tone="secondary" size="sm" aria-label={fill(w["website.contents.editIt"], row.name)} onClick={() => setOpen(row.id)}>
                  <IconWrite className="size-4" />
                  <span className="max-sm:hidden">{w["website.contents.edit"]}</span>
                </Button>
              ) : (
                <PartOfLink to={row.href} from={from} area={contents.all?.href} aria-label={fill(w["website.contents.editIt"], row.name)} className={buttonClass("secondary", "sm")}>
                  <IconWrite className="size-4" />
                  <span className="max-sm:hidden">{w["website.contents.edit"]}</span>
                </PartOfLink>
              )}
            </li>
          ))}
        </ul>
      ) : contents.all ? (
        <p className="px-5 pt-4 text-[0.9375rem] text-muted-foreground sm:px-6">{isHere || contents.add ? w["website.contents.none"] : null}</p>
      ) : null}
      {isHere || contents.all ? (
        <p className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 sm:px-6 ${rows.length > 0 ? "border-t border-border" : ""}`}>
          {isHere ? (
            <Button type="button" tone="secondary" size="sm" onClick={() => setOpen("new")}>
              <IconPlus className="size-4" />
              {w[contents.of === "people" ? "website.person.add" : "website.faq.add"]}
            </Button>
          ) : contents.add ? (
            <PartOfLink to={contents.add.href} from={from} area={contents.all?.href} className={buttonClass("secondary", "sm")}>
              <IconPlus className="size-4" />
              {contents.add.label}
            </PartOfLink>
          ) : null}
          {contents.all ? (
            <PartOfLink to={contents.all.href} from={from} className="tap-box text-sm font-semibold text-link underline-offset-4 hover:underline">
              {contents.all.label}
            </PartOfLink>
          ) : null}
        </p>
      ) : null}
      {open && contents.of === "people" ? (
        <PersonDialog key={open} {...dialog} address={address} person={contents.people.find((person: Person) => person.id === open) ?? null} team={contents.team} teams={sources.teams} />
      ) : open && contents.of === "faqs" ? (
        <FaqDialog key={open} {...dialog} address={address} faq={contents.faqs.find((faq: Faq) => faq.id === open) ?? null} topic={contents.topic} isFeatured={contents.isFeatured} topics={sources.topics} />
      ) : null}
    </div>
  );
}

interface Row {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly photo: string | null;
  readonly isShown: boolean;
  /** null for one that opens right here. */
  readonly href: string | null;
  readonly hasPhoto: boolean;
}

const fill = (words: string, name: string) => words.replace("{name}", () => name);

/** Up and down among those that are shown here. The buttons are inside the page's own form, so they send nothing of it. */
function Moves({ id, name, before, after, address, onMoved }: { readonly id: string; readonly name: string; readonly before: string | undefined; readonly after: string | undefined; readonly address: string; readonly onMoved: (() => void) | undefined }) {
  const fetcher = useFetcher();
  const word = useAdminWords();
  const move = async (to: string) => {
    await fetcher.submit({ intent: "move", id, to }, { method: "post", action: address });
    onMoved?.();
  };
  return (
    <span className="inline-flex max-sm:hidden">
      <IconButton aria-label={word("core.admin.up", { name })} disabled={!before || fetcher.state !== "idle"} onClick={() => before && void move(before)} className="min-h-9!">
        <IconArrowUp className="size-4" />
      </IconButton>
      <IconButton aria-label={word("core.admin.down", { name })} disabled={!after || fetcher.state !== "idle"} onClick={() => after && void move(after)} className="min-h-9!">
        <IconArrowDown className="size-4" />
      </IconButton>
    </span>
  );
}

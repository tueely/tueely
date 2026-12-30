// The sections of a page, to add, arrange and fill in. Each is a row that
// opens to its settings, with the section itself above them, as the site
// will draw it. The page around it holds them and saves them as JSON.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { DragHandle, fillWords, MarkdownEditor, moved, OpenButton, PhotoPicker, stay, uploadPhoto, useAdminFrame, useAdminWords, useDragRows } from "../../admin/index.js";
import {
  Badge,
  Button,
  Field,
  IconAlignLeft,
  IconArrowDown,
  IconArrowUp,
  IconButton,
  IconCalendarDays,
  IconChevronDown,
  IconClipboardPen,
  IconClock,
  IconCopy,
  IconGift,
  IconGrid,
  IconHandHeart,
  IconBroadcast,
  IconImage,
  IconImagePlus,
  IconImages,
  IconLayers,
  IconMail,
  IconMapPin,
  IconMegaphone,
  IconMessageHelp,
  IconMessageSquare,
  IconNewspaper,
  IconPlus,
  IconPointer,
  IconQuote,
  IconRoute,
  IconStar,
  IconTrash,
  IconUsers,
  IconVideo,
  Input,
  Select,
  type IconComponent,
} from "../../ui/index.js";
import { ContentsList } from "./contents-list.js";
import type { SectionContents } from "./section-contents.js";
import type { SectionView } from "./section-data.js";
import { emptySection, MOST_ITEMS, MOST_SECTIONS, SECTION_COUNTS, SECTION_TONES, type PageSection, type SectionItem, type SectionKind, type SectionLink, type SectionTone } from "./section.js";
import type { SectionSources } from "./section-sources.js";
import { Sections } from "./sections.js";

const ICONS: Readonly<Record<SectionKind, IconComponent>> = {
  text: IconAlignLeft,
  call: IconPointer,
  cards: IconGrid,
  steps: IconRoute,
  photos: IconImages,
  video: IconVideo,
  featured: IconStar,
  services: IconLayers,
  timetable: IconClock,
  events: IconCalendarDays,
  blog: IconNewspaper,
  reviews: IconQuote,
  gallery: IconImage,
  people: IconUsers,
  faq: IconMessageHelp,
  form: IconClipboardPen,
  channels: IconBroadcast,
  live: IconVideo,
  quotes: IconMessageSquare,
  giving: IconHandHeart,
  sharing: IconMegaphone,
  newsletter: IconMail,
  loyalty: IconGift,
  visit: IconMapPin,
  today: IconClock,
  story: IconAlignLeft,
};

/** What each kind has to fill in, besides its heading and background. */
const PARTS: Readonly<Partial<Record<SectionKind, readonly ("text" | "photo" | "side" | "links" | "items" | "from" | "count" | "video")[]>>> = {
  text: ["text", "photo", "side", "links"],
  call: ["text", "links", "photo", "side"],
  cards: ["text", "items", "links"],
  steps: ["text", "items", "links"],
  photos: ["text", "items"],
  video: ["video", "text", "photo"],
  featured: ["count"],
  services: ["from", "count"],
  timetable: ["from"],
  events: ["count"],
  blog: ["from", "count"],
  reviews: ["count"],
  gallery: ["count"],
  people: ["from"],
  faq: ["from", "count"],
  form: ["from", "text"],
  channels: ["from", "text", "count"],
  live: ["from", "text", "count"],
  quotes: ["from"],
  giving: ["from", "text", "links"],
  sharing: ["from", "text", "count"],
  newsletter: ["text"],
};

/** Fields to fill in can't be read on a strong colour, and what's live is painted with the brand's own. */
const tonesFor = (kind: SectionKind): readonly SectionTone[] =>
  kind === "form" || kind === "featured" ? ["plain", "muted", "soft"] : kind === "live" ? SECTION_TONES.filter((tone) => tone !== "brand") : SECTION_TONES;

export interface EditedSection extends PageSection {
  /** One every such page has, which can only be switched off. Its name when it has no heading. */
  readonly readyMade?: string;
}

export interface SectionsEditorProps {
  /** The page they're on, for the way back from what they show. */
  readonly page: string;
  readonly sections: readonly EditedSection[];
  readonly onChange: (sections: EditedSection[]) => void;
  readonly sources: SectionSources;
}

const newId = () => Math.random().toString(36).slice(2, 10).padEnd(6, "0");

/** Where a section is on the editor's page. */
const placeOf = (id: string) => `section-${id}`;

export function SectionsEditor({ page, sections, onChange, sources }: SectionsEditorProps) {
  const { words: w, headings } = sources;
  const word = useAdminWords();
  const linkList = useId();
  // A page that's one section, such as a form, is about that section.
  const [open, setOpen] = useState<string | null>(sections.length === 1 ? sections[0]!.id : null);
  const { hash } = useLocation();
  // Back from changing something a section shows, it's open as it was.
  useEffect(() => {
    const back = sections.find((section) => hash === `#${placeOf(section.id)}`);
    if (!back) return;
    setOpen(back.id);
    document.getElementById(placeOf(back.id))?.scrollIntoView();
    // Only when the page opens.
  }, [hash]);
  const [adding, setAdding] = useState(sections.length === 0);
  const has = (kind: SectionKind) => (sources.written as readonly SectionKind[]).includes(kind) || (sources.shown as readonly SectionKind[]).includes(kind) || kind === "today" || kind === "story";
  // A ready-made one whose feature is off has no row, but keeps its place.
  const listed = sections.map((section, at) => ({ section, at })).filter(({ section }) => has(section.kind) || !section.readyMade);
  const move = (from: number, to: number) => {
    if (listed[from] && listed[to]) onChange(moved(sections, listed[from].at, listed[to].at));
  };
  const drag = useDragRows(move);
  const change = (id: string, next: Partial<PageSection>) => onChange(sections.map((section) => (section.id === id ? { ...section, ...next } : section)));
  const add = (kind: SectionKind) => {
    const section = { ...emptySection(kind, newId()), from: kind === "form" ? (sources.choices.form?.[0]?.value ?? "") : "" };
    // Over the hours and address when the page ends with them.
    const at = sections.at(-1)?.kind === "visit" && kind !== "visit" ? sections.length - 1 : sections.length;
    onChange(sections.toSpliced(at, 0, section));
    setOpen(section.id);
    setAdding(false);
  };
  const nameOf = (section: EditedSection) => section.title || section.readyMade || headings[section.kind] || section.items.find((item) => item.title)?.title || w[`website.section.${section.kind}`];

  return (
    <div>
      <datalist id={linkList}>
        {sources.links.map((link) => (
          <option key={link.value} value={link.value}>
            {link.label}
          </option>
        ))}
      </datalist>
      <ol>
        {listed.map(({ section }, index) => {
          const Icon = ICONS[section.kind];
          const name = nameOf(section);
          const isOpen = open === section.id;
          const works = has(section.kind);
          const opens = works && section.kind !== "today" && section.kind !== "story";
          return (
            <li key={section.id} id={placeOf(section.id)} {...drag.row(index)} className={`scroll-mt-20 border-b border-border last:border-0 ${drag.dragging === index ? "opacity-40" : ""}`}>
              <div className="flex items-center gap-1.5 pl-2 pr-2 hover:bg-muted/50 sm:pl-3">
                <DragHandle title={w["website.sections.drag"]} {...drag.handle(index)} />
                <input
                  type="checkbox"
                  role="switch"
                  checked={section.on}
                  onChange={(event) => change(section.id, { on: event.target.checked })}
                  aria-label={fillWords(w["website.sections.show"], { name })}
                  className="switch-box mx-1.5"
                />
                <Row opens={opens} isOpen={isOpen} onOpen={() => setOpen(isOpen ? null : section.id)}>
                  <Icon className="size-4.5 shrink-0 text-muted-foreground" />
                  <span className={`min-w-0 flex-1 ${section.on ? "" : "text-muted-foreground"}`}>
                    <span className="line-clamp-2 font-medium leading-snug">{name}</span>
                    {name === w[`website.section.${section.kind}`] ? null : <span className="block truncate text-sm text-muted-foreground max-sm:hidden">{w[`website.section.${section.kind}`]}</span>}
                  </span>
                  {works ? null : <Badge>{w["website.sections.off"]}</Badge>}
                  {opens ? <IconChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} /> : null}
                </Row>
                {!section.readyMade && !works ? (
                  <IconButton aria-label={`${w["website.sections.remove"]}: ${name}`} onClick={() => onChange(sections.filter((other) => other.id !== section.id))}>
                    <IconTrash className="size-4" />
                  </IconButton>
                ) : null}
                <IconButton aria-label={word("core.admin.up", { name })} disabled={index === 0} onClick={() => move(index, index - 1)} className="min-h-9!">
                  <IconArrowUp className="size-4" />
                </IconButton>
                <IconButton aria-label={word("core.admin.down", { name })} disabled={index === listed.length - 1} onClick={() => move(index, index + 1)} className="min-h-9!">
                  <IconArrowDown className="size-4" />
                </IconButton>
              </div>
              {isOpen && opens ? (
                <Panel
                  page={page}
                  section={section}
                  sources={sources}
                  linkList={linkList}
                  onChange={(next) => change(section.id, next)}
                  onCopy={() => {
                    const id = newId();
                    const { readyMade: _, ...rest } = section;
                    onChange(sections.toSpliced(sections.indexOf(section) + 1, 0, { ...rest, id }));
                    setOpen(id);
                  }}
                  onRemove={() => {
                    onChange(sections.filter((other) => other.id !== section.id));
                    setOpen(null);
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className={`p-4 sm:px-6 sm:py-5 ${listed.length > 0 ? "border-t border-border" : ""}`}>
        {adding ? (
          <div className="grid gap-7">
            {(["written", "shown"] as const).map((group) => (
              <div key={group}>
                <h3 className="mb-3 text-sm font-semibold">{w[`website.sections.${group}`]}</h3>
                <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {sources[group].map((kind) => {
                    const Icon = ICONS[kind];
                    return (
                      <li key={kind}>
                        <button
                          type="button"
                          onClick={() => add(kind)}
                          className="flex size-full cursor-pointer items-start gap-3 rounded-[min(var(--radius-control),0.75rem)] border border-border bg-card p-3.5 text-left transition-colors hover:border-muted-foreground/60 hover:bg-muted"
                        >
                          <Icon className="mt-px size-5 shrink-0 text-link" />
                          <span className="min-w-0">
                            <span className="block text-[0.9375rem] font-semibold leading-snug">{w[`website.section.${kind}`]}</span>
                            <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">{w[`website.section.${kind}About`]}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <Button type="button" tone="secondary" disabled={sections.length >= MOST_SECTIONS} onClick={() => setAdding(true)}>
            <IconPlus className="size-4.5" />
            {w["website.sections.add"]}
          </Button>
        )}
      </div>
    </div>
  );
}

function Row({ opens, isOpen, onOpen, children }: { readonly opens: boolean; readonly isOpen: boolean; readonly onOpen: () => void; readonly children: ReactNode }) {
  const look = "flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-1.5 text-left";
  return opens ? (
    <OpenButton isOpen={isOpen} onPress={onOpen} className={look}>
      {children}
    </OpenButton>
  ) : (
    <span className={look}>{children}</span>
  );
}

interface PanelProps {
  readonly page: string;
  readonly section: EditedSection;
  readonly sources: SectionSources;
  /** The id of the list of addresses to choose from. */
  readonly linkList: string;
  readonly onChange: (next: Partial<PageSection>) => void;
  readonly onCopy: () => void;
  readonly onRemove: () => void;
}

/** One section's settings, under a drawing of it and what's in it. */
function Panel({ page, section, sources, linkList, onChange, onCopy, onRemove }: PanelProps) {
  const { kind } = section;
  const { words: w, headings } = sources;
  const parts = PARTS[kind] ?? [];
  const heading = kind === "form" ? sources.choices.form?.find((form) => form.value === section.from)?.label : headings[kind];
  const choices = sources.choices[kind] ?? [];
  const isWritten = (sources.written as readonly SectionKind[]).includes(kind);
  const { view, contents, again } = useDrawn(section, sources.preview);
  return (
    <div className="border-t border-border bg-muted/40">
      <SectionPreview view={view} title={w["website.sections.preview"]} empty={w["website.sections.previewEmpty"]} />
      {contents ? (
        <section aria-label={w["website.contents.title"]} className="border-b border-border bg-card">
          <header className="border-b border-border px-5 py-3.5 sm:px-6">
            <h3 className="text-[0.9375rem] font-bold leading-snug">{w["website.contents.title"]}</h3>
            {contents.note ? <p className="mt-0.5 text-sm text-muted-foreground">{contents.note}</p> : null}
          </header>
          <ContentsList contents={contents} sources={sources} from={{ title: page, at: placeOf(section.id) }} onChanged={again} />
        </section>
      ) : null}
      <div className="grid gap-6 px-5 py-6 sm:px-6">
        {/* The ones that are all choice start with it. */}
        {parts.includes("from") ? (
          kind === "form" && choices.length === 0 ? (
            <p className="text-[0.9375rem]">{w["website.sections.noForms"]}</p>
          ) : choices.length > 0 ? (
            <Field label={w[`website.sections.from.${kind as "services" | "timetable" | "blog" | "people" | "faq" | "form" | "channels" | "live" | "quotes" | "giving" | "sharing"}`]}>
              {(ids) => (
                <Select {...ids} value={section.from} onChange={(event) => onChange({ from: event.target.value })} className="max-w-md">
                  {kind === "form" ? null : <option value="">{w[`website.sections.all.${kind as "services" | "timetable" | "blog" | "people" | "faq" | "channels" | "live" | "quotes" | "giving" | "sharing"}`]}</option>}
                  {choices.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : null
        ) : null}
        <Field label={w["website.sections.title"]} {...(isWritten || section.title ? {} : { hint: fillWords(w["website.sections.titleHint"], { title: heading ?? "" }) })}>
          {(ids) => <Input {...ids} value={section.title} onChange={(event) => onChange({ title: event.target.value })} onKeyDown={stay} maxLength={120} placeholder={isWritten ? "" : (heading ?? "")} />}
        </Field>
        {parts.includes("video") ? (
          <Field label={w["website.sections.video"]} hint={w["website.sections.videoHint"]}>
            {(ids) => <Input {...ids} value={section.video} onChange={(event) => onChange({ video: event.target.value })} onKeyDown={stay} maxLength={500} inputMode="url" placeholder="https://" />}
          </Field>
        ) : null}
        {parts.includes("text") ? <MarkdownEditor key={section.id} label={w["website.sections.text"]} defaultValue={section.text} rows={kind === "text" ? 8 : 3} maxLength={10_000} onChange={(text) => onChange({ text })} /> : null}
        {parts.includes("items") ? <Items section={section} words={w} linkList={linkList} onChange={(items) => onChange({ items })} /> : null}
        {parts.includes("links") ? <Buttons links={section.links} words={w} linkList={linkList} onChange={(links) => onChange({ links })} /> : null}
        {parts.includes("photo") ? (
          <PhotoPicker label={w["website.sections.photo"]} photo={section.photo} photoAlt={section.photoAlt} onChange={onChange}>
            {parts.includes("side") && section.photo ? (
              <Swatches
                label={w["website.sections.side"]}
                options={(["left", "right"] as const).map((side) => ({ value: side, label: w[`website.sections.side.${side}`] }))}
                value={section.side}
                onChange={(side) => onChange({ side })}
              />
            ) : null}
          </PhotoPicker>
        ) : null}
        <div className="flex flex-wrap gap-x-10 gap-y-6">
          <Swatches
            label={w["website.sections.tone"]}
            options={tonesFor(kind).map((tone) => ({ value: tone, label: w[`website.sections.tone.${tone}`], swatch: SWATCHES[tone] }))}
            value={section.tone}
            onChange={(tone) => onChange({ tone })}
          />
          {parts.includes("count") ? (
            <Field label={w["website.sections.count"]}>
              {(ids) => <Input {...ids} type="number" min={1} max={12} value={section.count || SECTION_COUNTS[kind]} onChange={(event) => onChange({ count: Number(event.target.value) })} onKeyDown={stay} className="w-24!" />}
            </Field>
          ) : null}
        </div>
        {section.readyMade ? null : (
          <p className="flex flex-wrap gap-1 border-t border-border pt-4">
            <Button type="button" tone="ghost" size="sm" onClick={onCopy}>
              <IconCopy className="size-4" />
              {w["website.sections.copy"]}
            </Button>
            <Button type="button" tone="ghost" size="sm" className="text-danger" onClick={onRemove}>
              <IconTrash className="size-4" />
              {w["website.sections.remove"]}
            </Button>
          </p>
        )}
      </div>
    </div>
  );
}

const SWATCHES: Readonly<Record<SectionTone, string>> = { plain: "bg-background", muted: "bg-muted", soft: "bg-primary-soft", brand: "bg-primary", ink: "bg-ink" };

/** One of a few, side by side, with its colour when it has one. */
function Swatches<Value extends string>({ label, options, value, onChange }: { readonly label: string; readonly options: readonly { readonly value: Value; readonly label: string; readonly swatch?: string }[]; readonly value: Value; readonly onChange: (value: Value) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[min(var(--radius-control),0.75rem)] border border-border bg-card px-3 text-sm font-semibold has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.swatch ? <span aria-hidden="true" className={`size-5 rounded-full border border-foreground/20 ${option.swatch}`} /> : null}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Words = SectionSources["words"];

interface ButtonsProps {
  readonly links: readonly SectionLink[];
  readonly words: Words;
  readonly linkList: string;
  readonly onChange: (links: SectionLink[]) => void;
}

/** Up to two buttons. Half of one is kept while it's being typed, and dropped when it's saved. */
function Buttons({ links, words: w, linkList, onChange }: ButtonsProps) {
  const both = [links[0] ?? { label: "", href: "" }, links[1] ?? { label: "", href: "" }];
  const change = (at: number, next: Partial<SectionLink>) => onChange(both.map((link, index) => (index === at ? { ...link, ...next } : link)));
  const isFilled = both[0]!.label !== "" || both[0]!.href !== "";
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{w["website.sections.links"]}</legend>
      <p className="mb-2.5 mt-0.5 text-[0.8125rem] leading-snug text-muted-foreground">{w["website.sections.linkHint"]}</p>
      <div className="grid gap-2.5">
        {both.slice(0, isFilled ? 2 : 1).map((link, index) => (
          <LinkFields key={index} link={link} words={w} linkList={linkList} onChange={(next) => change(index, next)} />
        ))}
      </div>
    </fieldset>
  );
}

function LinkFields({ link, words: w, linkList, onChange }: { readonly link: SectionLink; readonly words: Words; readonly linkList: string; readonly onChange: (next: Partial<SectionLink>) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Input value={link.label} onChange={(event) => onChange({ label: event.target.value })} onKeyDown={stay} maxLength={60} aria-label={w["website.sections.linkLabel"]} placeholder={w["website.sections.linkLabel"]} />
      <Input value={link.href} onChange={(event) => onChange({ href: event.target.value })} onKeyDown={stay} maxLength={500} list={linkList} aria-label={w["website.sections.linkHref"]} placeholder={w["website.sections.linkHref"]} />
    </div>
  );
}

const EMPTY_ITEM: SectionItem = { photo: "", photoAlt: "", title: "", text: "", link: null };

/** The tiles, steps or photos in a section. */
function Items({ section, words: w, linkList, onChange }: { readonly section: PageSection; readonly words: Words; readonly linkList: string; readonly onChange: (items: SectionItem[]) => void }) {
  const kind = section.kind as "cards" | "steps" | "photos";
  const { items } = section;
  const word = useAdminWords();
  const upload = useAdminFrame()?.upload;
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const change = (at: number, next: Partial<SectionItem>) => onChange(items.map((item, index) => (index === at ? { ...item, ...next } : item)));
  const full = items.length >= MOST_ITEMS;

  /** Several photos at once: one tile each. */
  const addPhotos = async (files: readonly File[]) => {
    if (!upload) return;
    const added: SectionItem[] = [];
    setNote(word("core.editor.uploading"));
    try {
      for (const file of files.slice(0, MOST_ITEMS - items.length)) added.push({ ...EMPTY_ITEM, photo: await uploadPhoto(file, upload) });
      setNote(null);
    } catch (error) {
      setNote((error instanceof Error && error.message) || word("core.editor.uploadFailed"));
    }
    if (added.length > 0) onChange([...items, ...added]);
  };

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2.5 text-sm font-semibold">{w[`website.sections.items.${kind}`]}</legend>
      <ol className="grid gap-3">
        {items.map((item, index) => {
          const name = item.title || `${index + 1}`;
          const words = (
            <>
              <Input value={item.title} onChange={(event) => change(index, { title: event.target.value })} onKeyDown={stay} maxLength={160} aria-label={w[kind === "photos" ? "website.sections.caption" : "website.sections.itemTitle"]} placeholder={w[kind === "photos" ? "website.sections.caption" : "website.sections.itemTitle"]} />
              {kind === "photos" ? null : (
                <>
                  <textarea
                    value={item.text}
                    onChange={(event) => change(index, { text: event.target.value })}
                    rows={2}
                    maxLength={2000}
                    aria-label={w["website.sections.itemText"]}
                    placeholder={w["website.sections.itemText"]}
                    className="field-sizing-content min-h-20 w-full rounded-[min(var(--radius-control),0.875rem)] border border-border bg-card px-3.5 py-2.5 text-base leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70 hover:border-muted-foreground/50 focus:border-ring focus:ring-3 focus:ring-ring/20 sm:text-[0.9375rem]"
                  />
                  <LinkFields link={item.link ?? { label: "", href: "" }} words={w} linkList={linkList} onChange={(next) => change(index, { link: { label: "", href: "", ...item.link, ...next } })} />
                </>
              )}
            </>
          );
          return (
            <li key={index} className="rounded-[min(var(--radius-card),0.875rem)] border border-border bg-card p-3.5 sm:p-4">
              {kind === "steps" ? (
                <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                  <span aria-hidden="true" className="type-number grid size-9 place-items-center rounded-full bg-primary text-lg text-primary-foreground">
                    {index + 1}
                  </span>
                  <div className="grid gap-2.5">{words}</div>
                </div>
              ) : (
                <PhotoPicker label={w["website.sections.photo"]} photo={item.photo} photoAlt={item.photoAlt} onChange={(next) => change(index, next)}>
                  <div className="grid gap-2.5">{words}</div>
                </PhotoPicker>
              )}
              <p className="mt-2 flex justify-end">
                <IconButton aria-label={word("core.admin.up", { name })} disabled={index === 0} onClick={() => onChange(moved(items, index, index - 1))} className="min-h-9!">
                  <IconArrowUp className="size-4" />
                </IconButton>
                <IconButton aria-label={word("core.admin.down", { name })} disabled={index === items.length - 1} onClick={() => onChange(moved(items, index, index + 1))} className="min-h-9!">
                  <IconArrowDown className="size-4" />
                </IconButton>
                <IconButton aria-label={`${w["website.sections.remove"]}: ${name}`} onClick={() => onChange(items.filter((_, at) => at !== index))} className="min-h-9!">
                  <IconTrash className="size-4" />
                </IconButton>
              </p>
            </li>
          );
        })}
      </ol>
      <p className={`flex flex-wrap items-center gap-2 ${items.length > 0 ? "mt-3" : ""}`}>
        {kind === "photos" ? (
          <>
            <Button type="button" tone="secondary" size="sm" disabled={full || !upload} onClick={() => picker.current?.click()}>
              <IconImagePlus className="size-4" />
              {w["website.sections.addItem.photos"]}
            </Button>
            <input
              ref={picker}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              hidden
              onChange={(event) => {
                void addPhotos([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </>
        ) : (
          <Button type="button" tone="secondary" size="sm" disabled={full} onClick={() => onChange([...items, EMPTY_ITEM])}>
            <IconPlus className="size-4" />
            {w[`website.sections.addItem.${kind}`]}
          </Button>
        )}
        <span role="status" className="text-sm text-muted-foreground">
          {note}
        </span>
      </p>
    </fieldset>
  );
}

/** How wide the page is that a section is drawn on, before it's made to fit. */
const WIDE = 1280;

interface Drawn {
  /** undefined until the server has answered. */
  readonly view: SectionView | null | undefined;
  readonly contents: SectionContents | null;
}

/** What the server makes of a section: how it looks and what's in it, a moment after the last change. `again` asks once more, after something it shows was changed. */
function useDrawn(section: EditedSection, address: string): Drawn & { readonly again: () => void } {
  const [drawn, setDrawn] = useState<Drawn>({ view: undefined, contents: null });
  const [round, setRound] = useState(0);
  const { readyMade: _, on: __, ...rest } = section;
  const json = JSON.stringify(rest);
  const asked = useRef("");
  useEffect(() => {
    const stop = new AbortController();
    const isTyping = asked.current !== "" && asked.current !== json;
    const timer = window.setTimeout(
      async () => {
        asked.current = json;
        try {
          const response = await fetch(address, { method: "POST", body: new URLSearchParams({ section: json }), signal: stop.signal });
          if (response.ok) setDrawn((await response.json()) as Drawn);
        } catch {
          // No connection, or another change came first: what's drawn stays.
        }
      },
      isTyping ? 450 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [json, address, round]);
  return { ...drawn, again: () => setRound((now) => now + 1) };
}

/** The section as the site will draw it, smaller. */
function SectionPreview({ view, title, empty }: { readonly view: Drawn["view"]; readonly title: string; readonly empty: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, zoom: 0 });
  useEffect(() => {
    if (!box.current) return;
    // Laid out as wide as this screen is, so that it's the phone's layout on a phone.
    const watch = new ResizeObserver(([entry]) => {
      const width = Math.min(WIDE, window.innerWidth);
      setSize({ width, zoom: (entry?.contentRect.width ?? 0) / width });
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} role="img" aria-label={title} className="max-h-[27rem] overflow-y-auto border-b border-border bg-background">
      {view === null ? (
        <p className="px-6 py-10 text-center text-[0.9375rem] text-muted-foreground">{empty}</p>
      ) : view && size.zoom > 0 ? (
        <div inert style={{ width: size.width, zoom: size.zoom }}>
          <Sections sections={[view]} />
        </div>
      ) : (
        <div className="h-40" />
      )}
    </div>
  );
}

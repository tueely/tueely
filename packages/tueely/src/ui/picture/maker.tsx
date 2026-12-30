// The sheet a picture is made on: the picture as it will be saved, what can
// be chosen beside it, and the ways to take it along. Visitors choose the
// shape and get the owner's look. The team can change everything on it, keep
// that for the next one, and make a short address to print. Fetched when it
// opens: see button.tsx.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { PICTURE_ADDRESSES, PICTURE_COLOURS, PICTURE_SHAPES, PICTURE_WORDS, printedAddress, type PictureAddress, type PictureColours, type PictureLook, type PictureShape, type PictureView, type PictureWords } from "../../core/index.js";
import { glide } from "../answer.js";
import { Choice } from "../choices.js";
import { Button, buttonClass, Field, IconButton, Input, Select, Switch, TextArea } from "../form.js";
import { IconArrowLeft, IconArrowRight, IconCheck, IconClose, IconCopy, IconDownload, IconImagePlus, IconSend } from "../icons.js";
import { paintPictures, type PaintedPicture, type PictureOrder } from "./paint.js";

/** What's on it right now. */
interface Draft {
  readonly shape: PictureShape;
  readonly colours: PictureColours;
  readonly words: PictureWords;
  readonly title: string;
  readonly line: string;
  readonly text: string;
  readonly by: string;
  /** Which photo is on the front. -1 for none at all. */
  readonly photo: number;
  readonly address: PictureAddress;
  readonly own: string;
  readonly code: boolean;
}

export interface PictureMakerProps {
  readonly picture: PictureView;
  readonly onClose: () => void;
}

/** Open for as long as it's on the page. */
export default function PictureMaker({ picture, onClose }: PictureMakerProps) {
  const { desk, look, words: w } = picture;
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Draft>(() => ({
    shape: look.shape,
    colours: look.colours,
    words: look.words,
    title: picture.title,
    line: picture.line,
    text: picture.text,
    by: picture.by ?? "",
    photo: picture.photos.length > 0 ? 0 : -1,
    address: look.address === "list" && !picture.list ? "page" : look.address,
    own: look.own,
    code: look.code,
  }));
  // Photos added here are only for this picture: they aren't sent anywhere.
  const [added, setAdded] = useState<readonly string[]>([]);
  const photos = [...picture.photos, ...added];
  const change = (next: Partial<Draft>) => setDraft((before) => ({ ...before, ...next }));
  const { painted, hasFailed } = usePictures(orderOf(picture, photos, draft));

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    // Not the button to close it, which is the first thing in it.
    heading.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onClick={(event) => {
        // Beside it closes it, unless there may be something typed in it.
        if (!desk && event.target === event.currentTarget) dialog.current?.close();
      }}
      className={`tueely-dialog on-card m-auto h-dvh max-h-none w-full max-w-none overflow-hidden p-0 text-left shadow-2xl sm:h-[min(50rem,calc(100dvh-3rem))] sm:rounded-[min(var(--radius-card),1.25rem)] ${desk ? "sm:w-[min(68rem,calc(100vw-3rem))]" : "sm:w-[min(54rem,calc(100vw-3rem))]"}`}
    >
      <div
        className={`grid h-full [grid-template-areas:'head'_'view'_'desk'_'foot'] sm:grid-rows-[auto_minmax(0,1fr)_auto] sm:[grid-template-areas:'view_head'_'view_desk'_'view_foot'] ${
          desk ? "grid-rows-[auto_minmax(0,40%)_minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)]" : "grid-rows-[auto_minmax(0,1fr)_auto_auto] sm:grid-cols-[minmax(0,1fr)_20rem]"
        }`}
      >
        <header className="flex items-start justify-between gap-4 py-3 pl-5 pr-2 [grid-area:head] sm:pl-7 sm:pr-3 sm:pt-5">
          <h2 ref={heading} tabIndex={-1} id={`${id}-title`} className="display-xs pt-2.5 outline-none">
            {w[desk ? "makeHeading" : "heading"]}
          </h2>
          <IconButton aria-label={w.close!} onClick={() => dialog.current?.close()}>
            <IconClose />
          </IconButton>
        </header>

        <Preview pictures={painted} isLong={draft.shape === "long"} failed={hasFailed ? w.failed! : null} title={draft.title || picture.name} words={w} />

        <div className={`px-5 [grid-area:desk] sm:overflow-y-auto sm:overscroll-contain sm:px-7 ${desk ? "overflow-y-auto overscroll-contain pb-8 pt-5" : "pb-1 pt-4 sm:pb-6"} sm:pt-2`}>
          <Shapes value={draft.shape} onChange={(shape) => change({ shape })} isShort={desk !== null} words={w} />
          {desk ? (
            <Desk picture={picture} desk={desk} photos={photos} draft={draft} change={change} onPhoto={(photo) => setAdded((before) => [...before, photo])} />
          ) : painted && draft.shape !== "long" && (painted.length > 1 || draft.words !== look.words) ? (
            <div className="mt-4 sm:mt-6">
              <HowMuch value={draft.words} of={["all", "first"]} onChange={(words) => change({ words })} words={w} />
            </div>
          ) : null}
        </div>

        <footer className={`px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 [grid-area:foot] sm:px-7 sm:pb-6 ${desk ? "border-t border-border" : ""}`}>
          <TakeAlong pictures={painted} words={w} />
        </footer>
      </div>
    </dialog>
  );
}

/** Everything the one who draws needs to know. */
function orderOf(picture: PictureView, photos: readonly string[], { photo, address, own, code, ...draft }: Draft): PictureOrder {
  const url = address === "list" ? (picture.list ?? picture.page) : address === "site" ? picture.home : picture.page;
  const printed = address === "none" ? "" : address === "own" ? own.trim() : printedAddress(url);
  // A code can lead wherever something that looks like an address says.
  const leadsTo = address === "own" && /^\S+\.\S+$/.test(printed) ? `https://${printed.replace(/^https?:\/\//i, "")}` : url;
  return {
    ...draft,
    title: draft.title.trim(),
    line: draft.line.trim(),
    text: draft.text.trim(),
    by: picture.by === null ? null : draft.by.trim(),
    photos: photo < 0 ? [] : [photos[photo]!, ...photos.filter((_, index) => index !== photo)],
    plays: picture.plays,
    name: picture.name,
    logo: picture.logo,
    address: printed,
    leadsTo: code ? leadsTo : null,
    scan: picture.words[printed ? "scan" : "scanOnly"]!,
  };
}

/** Draws them, and again a moment after something changes. What was there stays until the new ones are ready. */
function usePictures(order: PictureOrder): { readonly painted: readonly PaintedPicture[] | null; readonly hasFailed: boolean } {
  const [painted, setPainted] = useState<readonly PaintedPicture[] | null>(null);
  const [hasFailed, setFailed] = useState(false);
  const isFirst = useRef(true);
  const wanted = JSON.stringify(order);
  useEffect(() => {
    const stopped = new AbortController();
    const timer = window.setTimeout(
      () =>
        void paintPictures(JSON.parse(wanted) as PictureOrder, stopped.signal).then(
          (next) => {
            if (!next) return;
            isFirst.current = false;
            setPainted(next);
            setFailed(false);
          },
          (error: unknown) => {
            console.error("The picture couldn't be drawn:", error);
            setFailed(true);
          },
        ),
      isFirst.current ? 0 : 160,
    );
    return () => {
      window.clearTimeout(timer);
      stopped.abort();
    };
  }, [wanted]);
  useEffect(() => () => painted?.forEach(({ url }) => URL.revokeObjectURL(url)), [painted]);
  return { painted, hasFailed };
}

type Words = PictureView["words"];
const fill = (text: string | undefined, values: Readonly<Record<string, string | number>>) => Object.entries(values).reduce((said, [name, value]) => said.replace(`{${name}}`, String(value)), text ?? "");

interface PreviewProps {
  readonly pictures: readonly PaintedPicture[] | null;
  readonly isLong: boolean;
  readonly failed: string | null;
  readonly title: string;
  readonly words: Words;
}

/** The pictures as they'll be saved, one at a time. They're real ones: holding a finger on one, or a right click, saves it too. */
function Preview({ pictures, isLong, failed, title, words: w }: PreviewProps) {
  const strip = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const count = pictures?.length ?? 0;
  const at = Math.min(current, Math.max(0, count - 1));
  const step = (by: number) => strip.current?.scrollTo({ left: (at + by) * strip.current.clientWidth, behavior: glide() });
  const place = (index: number) => fill(w.of, { number: index + 1, count });
  return (
    <div className="relative flex min-h-0 min-w-0 flex-col bg-muted [grid-area:view]">
      {pictures && !failed ? (
        <ul
          ref={strip}
          tabIndex={count > 1 ? 0 : undefined}
          onScroll={({ currentTarget }) => setCurrent(Math.round(currentTarget.scrollLeft / Math.max(1, currentTarget.clientWidth)))}
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain outline-none [scrollbar-width:none] focus-visible:shadow-[inset_0_0_0_2px_var(--color-ring)]"
        >
          {pictures.map(({ url, width, height }, index) => (
            <li key={index} className={`flex h-full w-full shrink-0 snap-center snap-always justify-center p-5 sm:p-8 ${isLong ? "items-start overflow-y-auto overscroll-contain" : "items-center"}`}>
              <img
                src={url}
                width={width}
                height={height}
                alt={count > 1 ? `${title}, ${place(index)}` : title}
                className={`rounded-[0.375rem] shadow-[0_1px_2px,0_18px_44px_-18px] shadow-ink/35 ${isLong ? "h-auto w-full max-w-96" : "h-auto max-h-full w-auto max-w-full"}`}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p role={failed ? "alert" : "status"} className="m-auto max-w-xs p-8 text-center font-semibold text-muted-foreground">
          {failed ?? w.drawing}
        </p>
      )}
      {count > 1 && !failed ? (
        <div className="flex items-center justify-center gap-2 pb-2 sm:pb-5">
          <IconButton aria-label={w.previous!} aria-disabled={at === 0} onClick={() => step(-1)} className="aria-disabled:opacity-30">
            <IconArrowLeft />
          </IconButton>
          <span role="status" className="type-figures min-w-16 text-center text-sm font-semibold">
            {place(at)}
          </span>
          <IconButton aria-label={w.next!} aria-disabled={at === count - 1} onClick={() => step(1)} className="aria-disabled:opacity-30">
            <IconArrowRight />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}

/** Each drawn as small as an icon. */
const OUTLINES: Readonly<Record<PictureShape, string>> = { portrait: "h-5 w-4", square: "size-4.5", story: "h-5.5 w-3", wide: "h-3.5 w-6", long: "h-6 w-2.5 border-b-0! rounded-b-none!" };

/** In a row of five. With room to spare they're under each other, and say what each is for. */
function Shapes({ value, onChange, isShort, words: w }: { readonly value: PictureShape; readonly onChange: (shape: PictureShape) => void; readonly isShort: boolean; readonly words: Words }) {
  return (
    <Group legend={w.shape!}>
      <div className={`grid grid-cols-5 gap-1.5 ${isShort ? "sm:gap-2" : "sm:grid-cols-1"}`}>
        {PICTURE_SHAPES.map((shape) => (
          <Choice key={shape} name="picture-shape" value={shape} checked={value === shape} onChange={() => onChange(shape)} className={`${TILE} ${isShort ? "" : "sm:flex-row! sm:justify-start! sm:gap-3! sm:px-3! sm:text-left!"}`}>
            <span className={`grid h-6 place-items-center ${isShort ? "" : "sm:w-7"}`}>
              <span className={`rounded-[0.1875rem] border-2 border-current ${OUTLINES[shape]}`} />
            </span>
            <span className={isShort ? "" : "sm:text-[0.9375rem]"}>
              {w[`shape.${shape}`]}
              {isShort ? null : <span className="hidden text-[0.8125rem] font-normal leading-snug opacity-75 sm:block">{w[`use.${shape}`]}</span>}
            </span>
          </Choice>
        ))}
      </div>
    </Group>
  );
}

const TILE = "min-w-0 flex-col gap-1.5 px-1! py-2.5 text-[0.8125rem]!";

function HowMuch({ value, of, onChange, words: w }: { readonly value: PictureWords; readonly of: readonly PictureWords[]; readonly onChange: (words: PictureWords) => void; readonly words: Words }) {
  return (
    <Group legend={w.words!}>
      <div className={`grid gap-1.5 ${of.length > 2 ? "grid-cols-3 sm:gap-2" : "grid-cols-2"}`}>
        {of.map((words) => (
          <Choice key={words} name="picture-words" value={words} checked={value === words} onChange={() => onChange(words)} className="min-w-0 px-2! py-2 text-[0.8125rem]! leading-tight">
            {w[`words.${words}`]}
          </Choice>
        ))}
      </div>
    </Group>
  );
}

/** What the team can change besides the shape. */
function Desk({ picture, desk, photos, draft, change, onPhoto }: { readonly picture: PictureView; readonly desk: NonNullable<PictureView["desk"]>; readonly photos: readonly string[]; readonly draft: Draft; readonly change: (next: Partial<Draft>) => void; readonly onPhoto: (photo: string) => void }) {
  const { words: w } = picture;
  const addresses = { page: picture.page, list: picture.list, site: picture.home };
  const hasText = draft.text.trim() !== "";
  return (
    <div className="mt-6 grid grid-cols-1 gap-6">
      <Group legend={w.colours!}>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {PICTURE_COLOURS.map((colours) => (
            <Choice key={colours} name="picture-colours" value={colours} checked={draft.colours === colours} onChange={() => change({ colours })} className={TILE}>
              <span className="flex h-9 w-7.5 flex-col justify-end overflow-hidden rounded-[0.25rem] ring-1 ring-current/30" style={{ background: SWATCHES[colours].ground }}>
                <span className="h-2" style={{ background: SWATCHES[colours].foot }} />
              </span>
              {w[`colours.${colours}`]}
            </Choice>
          ))}
        </div>
      </Group>

      <div className="grid grid-cols-1 gap-4">
        <Field label={w.title}>{(ids) => <Input {...ids} value={draft.title} onChange={(event) => change({ title: event.target.value })} maxLength={160} dir="auto" />}</Field>
        <Field label={w.line}>{(ids) => <Input {...ids} value={draft.line} onChange={(event) => change({ line: event.target.value })} maxLength={160} dir="auto" />}</Field>
        <Field label={w.text}>{(ids) => <TextArea {...ids} value={draft.text} onChange={(event) => change({ text: event.target.value })} rows={5} dir="auto" />}</Field>
        {picture.by === null ? null : <Field label={w.by}>{(ids) => <TextArea {...ids} value={draft.by} onChange={(event) => change({ by: event.target.value })} rows={2} maxLength={300} dir="auto" />}</Field>}
        {hasText ? <HowMuch value={draft.words} of={draft.shape === "long" ? ["all", "title"] : PICTURE_WORDS} onChange={(words) => change({ words })} words={w} /> : null}
      </div>

      <Group legend={w.photo!}>
        <div className="flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <PhotoChoice key={photo} checked={draft.photo === index} onChoose={() => change({ photo: index })} label={fill(w.photoOf, { number: index + 1 })}>
              <img src={photo} alt="" loading="lazy" className="size-full object-cover" />
            </PhotoChoice>
          ))}
          {photos.length > 0 ? (
            <PhotoChoice checked={draft.photo < 0} onChoose={() => change({ photo: -1 })} label={w.photoNone!}>
              <span className="grid size-full place-items-center bg-muted p-1 text-center text-xs font-semibold leading-tight">{w.photoNone}</span>
            </PhotoChoice>
          ) : null}
          <label className="grid h-16 min-w-16 cursor-pointer place-items-center rounded-[0.625rem] border border-dashed border-muted-foreground/50 px-3 text-center text-xs font-semibold leading-tight text-muted-foreground hover:border-foreground hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
            <span className="grid justify-items-center gap-1">
              <IconImagePlus className="size-5" />
              {w.photoAdd}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                event.target.value = "";
                onPhoto(URL.createObjectURL(file));
                change({ photo: photos.length });
              }}
            />
          </label>
        </div>
      </Group>

      <div className="grid grid-cols-1 gap-4">
        <Field label={w.address}>
          {(ids) => (
            <Select {...ids} value={draft.address} onChange={(event) => change({ address: event.target.value as PictureAddress })}>
              {PICTURE_ADDRESSES.filter((address) => address !== "list" || picture.list).map((address) => (
                <option key={address} value={address}>
                  {fill(w[`address.${address}`], { address: printedAddress(addresses[address as keyof typeof addresses] ?? "") })}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {draft.address === "own" ? (
          <Field label={w.own}>{(ids) => <Input {...ids} value={draft.own} onChange={(event) => change({ own: event.target.value })} maxLength={120} autoCapitalize="none" autoCorrect="off" spellCheck={false} />}</Field>
        ) : null}
        {desk.shortens && draft.address === "page" && picture.page !== picture.home ? <Shorten picture={picture} href={desk.href} onDone={(own) => change({ address: "own", own })} /> : null}
        <Switch label={w.code} hint={w.codeHint} checked={draft.code} onChange={(event) => change({ code: event.target.checked })} />
      </div>

      {desk.setsLook ? <Usual picture={picture} href={desk.href} draft={draft} /> : null}
    </div>
  );
}

const SWATCHES: Readonly<Record<PictureColours, { readonly ground: string; readonly foot: string }>> = {
  brand: { ground: "var(--page-sign)", foot: "var(--color-ink)" },
  paper: { ground: "var(--color-background)", foot: "var(--page-primary)" },
  dark: { ground: "var(--color-ink)", foot: "var(--page-primary)" },
};

function Group({ legend, children }: { readonly legend: string; readonly children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

function PhotoChoice({ checked, onChoose, label, children }: { readonly checked: boolean; readonly onChoose: () => void; readonly label: string; readonly children: ReactNode }) {
  return (
    <label className="relative size-16 cursor-pointer overflow-hidden rounded-[0.625rem] border border-border has-checked:border-foreground has-checked:ring-2 has-checked:ring-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring">
      <input type="radio" name="picture-photo" aria-label={label} checked={checked} onChange={onChoose} className="absolute inset-0 z-10 size-full cursor-pointer appearance-none outline-none" />
      {children}
    </label>
  );
}

/** Sends something to the api, and gives its answer. Someone who's been signed out gets an empty one. */
async function send(href: string, fields: Readonly<Record<string, string>>): Promise<{ readonly ok?: boolean; readonly message?: string; readonly address?: string }> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  try {
    return (await (await fetch(href, { method: "POST", body })).json()) as { ok?: boolean };
  } catch {
    return {};
  }
}

/** "www.example.com/" and a box: one word for a page whose own address nobody would type. */
function Shorten({ picture, href, onDone }: { readonly picture: PictureView; readonly href: string; readonly onDone: (address: string) => void }) {
  const { words: w } = picture;
  const id = useId();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const make = async () => {
    if (!name.trim() || isBusy) return;
    setBusy(true);
    const answer = await send(href, { intent: "short", name, target: picture.page, title: picture.title });
    setBusy(false);
    if (answer.ok && answer.address) onDone(answer.address);
    else setProblem(answer.message ?? w.notSaved!);
  };
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {w.short}
      </label>
      <div className="flex gap-2">
        <span className="flex min-w-0 flex-1 items-center rounded-[min(var(--radius-control),0.875rem)] border border-border bg-card pl-3.5 text-[0.9375rem] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
          <span className="max-w-[55%] truncate text-muted-foreground">{printedAddress(picture.home)}</span>
          <span className="text-muted-foreground">/</span>
          <input
            id={id}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              void make();
            }}
            maxLength={40}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${id}-about`}
            {...(problem ? { "aria-invalid": true } : {})}
            className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-base outline-none sm:text-[0.9375rem]"
          />
        </span>
        <Button type="button" tone="secondary" disabled={!name.trim() || isBusy} onClick={() => void make()}>
          {w.shortMake}
        </Button>
      </div>
      <p id={`${id}-about`} role={problem ? "alert" : undefined} className={`text-[0.8125rem] leading-snug ${problem ? "font-semibold text-danger" : "text-muted-foreground"}`}>
        {problem ?? w.shortHint}
      </p>
    </div>
  );
}

/** Keeps the look for the next one, and says whether visitors get the button. */
function Usual({ picture, href, draft }: { readonly picture: PictureView; readonly href: string; readonly draft: Draft }) {
  const { words: w } = picture;
  const [kept, setKept] = useState<PictureLook>(picture.look);
  const [said, setSaid] = useState<{ readonly text: string; readonly isWrong: boolean } | null>(null);
  const { shape, colours, words, address, own, code } = draft;
  const now: PictureLook = { shape, colours, words, address, own: address === "own" ? own.trim() : "", code, visitors: kept.visitors };
  const isKept = JSON.stringify(now) === JSON.stringify(kept);
  const keep = async (look: PictureLook, done: string) => {
    const before = kept;
    setKept(look);
    const answer = await send(href, { intent: "look", look: JSON.stringify(look) });
    if (!answer.ok) setKept(before);
    setSaid(answer.ok ? (done ? { text: done, isWrong: false } : null) : { text: answer.message ?? w.notSaved!, isWrong: true });
  };
  return (
    <div className="grid grid-cols-1 gap-4 border-t border-border pt-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" tone="secondary" size="sm" disabled={isKept} onClick={() => void keep(now, w.usualDone!)}>
          {w.usual}
        </Button>
        <p role="status" className={`text-[0.8125rem] leading-snug ${said?.isWrong ? "font-semibold text-danger" : "text-muted-foreground"}`}>
          {said?.text}
        </p>
      </div>
      <Switch label={w.visitors} checked={kept.visitors} onChange={(event) => void keep({ ...kept, visitors: event.target.checked }, "")} />
    </div>
  );
}

/** Save, send or copy. On a phone sending comes first: that's also how a picture gets among someone's photos there. */
function TakeAlong({ pictures, words: w }: { readonly pictures: readonly PaintedPicture[] | null; readonly words: Words }) {
  const [isTouch, setTouch] = useState(false);
  const [isCopied, setCopied] = useState(false);
  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);
  useEffect(() => {
    if (!isCopied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [isCopied]);
  const files = pictures?.map(({ file }) => file) ?? [];
  const sends = files.length > 0 && typeof navigator.canShare === "function" && navigator.canShare({ files });
  const copies = !isTouch && files.length === 1 && typeof ClipboardItem === "function" && typeof navigator.clipboard?.write === "function";
  const save = (
    <Button type="button" key="save" tone={isTouch && sends ? "secondary" : "primary"} disabled={files.length === 0} onClick={() => void download(pictures ?? [])} className="min-w-0 flex-1">
      <IconDownload className="size-[1.15em]" />
      {files.length > 1 ? fill(w.saveAll, { count: files.length }) : w.save}
    </Button>
  );
  const sendButton = sends ? (
    <Button type="button" key="send" tone={isTouch ? "primary" : "secondary"} onClick={() => void navigator.share({ files }).catch(() => undefined)} className="min-w-0 flex-1">
      <IconSend className="size-[1.15em]" />
      {w.send}
    </Button>
  ) : null;
  return (
    <div className="flex gap-2">
      {isTouch ? [sendButton, save] : [save, sendButton]}
      {copies ? (
        <button
          type="button"
          onClick={() =>
            void copy(files[0]!).then(
              () => setCopied(true),
              () => undefined,
            )
          }
          className={`${buttonClass("secondary")} px-4!`}
        >
          {isCopied ? <IconCheck className="size-[1.15em] text-success" /> : <IconCopy className="size-[1.15em]" />}
          {isCopied ? w.copied : w.copy}
        </button>
      ) : null}
      <span role="status" className="sr-only">
        {isCopied ? w.copied : files.length > 1 ? fill(w.count, { count: files.length }) : ""}
      </span>
    </div>
  );
}

async function download(pictures: readonly PaintedPicture[]): Promise<void> {
  for (const [index, { file, url }] of pictures.entries()) {
    // Browsers drop all but one of several that start at once.
    if (index > 0) await new Promise((resolve) => window.setTimeout(resolve, 400));
    const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
    document.body.append(link);
    link.click();
    link.remove();
  }
}

/** Only PNG can be copied. Safari wants the promise itself, while the press still counts. */
async function copy(file: File): Promise<void> {
  const png = async (): Promise<Blob> => {
    if (file.type === "image/png") return file;
    const image = await createImageBitmap(file);
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser couldn't copy the picture."))), "image/png"));
  };
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]);
}

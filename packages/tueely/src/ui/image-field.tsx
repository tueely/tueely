// A photo field for admin forms: the current photo, a file to choose or
// drop, or an address to use. The action reads it with readImageField from
// tueely/server. Big photos are made smaller in the browser first, so one
// straight from a phone uploads quickly and fits.
import { useEffect, useId, useRef, useState } from "react";
import { buttonClass, Input } from "./form.js";
import { IconImagePlus, IconTrash } from "./icons.js";
import { shrinkPhoto } from "./shrink-photo.js";

export interface ImageFieldProps {
  /** The field's name; the form sends <name>File, <name>Url and <name>Remove. */
  readonly name: string;
  readonly label: string;
  readonly current: string | null;
  readonly words: { readonly upload: string; readonly url: string; readonly remove: string; readonly hint: string };
  readonly error?: string;
  /** The shape it's shown in on the site, such as "aspect-square". Default "aspect-[3/2]". */
  readonly shape?: string;
  /** "contain" shows all of it, for a logo. Default "cover". */
  readonly fit?: "cover" | "contain";
  /** Set for a picture people send to each other, such as a flyer: it's kept as a JPEG, which every app takes. */
  readonly toSend?: boolean;
  /** Only a file, and no address: for a picture that's kept with one thing, and deleted when that is. */
  readonly uploadsOnly?: boolean;
  /** The id of the form it belongs to, when it's on another part of the page. */
  readonly form?: string;
  readonly className?: string;
}

export function ImageField({ name, label, current, words, error, shape = "aspect-[3/2]", fit = "cover", toSend = false, uploadsOnly = false, form, className }: ImageFieldProps) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  // After saving, the page's own data has the new photo.
  useEffect(() => {
    setPreview(null);
    setRemoved(false);
    if (file.current) file.current.value = "";
  }, [current]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const choose = async (chosen: File | undefined) => {
    if (!chosen || !file.current) return;
    setBusy(true);
    const small = await shrinkPhoto(chosen, { toSend });
    setBusy(false);
    // The form sends what's in the file box, so the smaller photo goes in it.
    const box = new DataTransfer();
    box.items.add(small);
    file.current.files = box.files;
    setPreview(URL.createObjectURL(small));
    setRemoved(false);
  };
  const shown = preview ?? (removed ? null : current);

  return (
    <fieldset className={`min-w-0 ${className ?? ""}`}>
      <legend className="mb-1.5 text-sm font-semibold text-foreground">{label}</legend>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void choose(event.dataTransfer.files[0]);
        }}
        className={`relative overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border transition-colors ${shape} max-h-80 w-full ${
          error ? "border-danger" : over ? "border-ring bg-primary-soft" : shown ? "border-border" : "border-dashed border-muted-foreground/40 bg-muted"
        }`}
      >
        {shown ? <img src={shown} alt="" className={`absolute inset-0 size-full ${fit === "contain" ? "object-contain p-5" : "object-cover"}`} /> : null}
        <label
          htmlFor={id}
          className={`absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 p-4 text-center text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ring ${
            shown ? "bg-ink/60 text-ink-foreground opacity-0 transition-opacity hover:opacity-100 has-[:focus-visible]:opacity-100" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <IconImagePlus className="size-7" />
          {busy ? "…" : words.upload}
          <input
            form={form}
            ref={file}
            id={id}
            type="file"
            name={`${name}File`}
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            {...(error ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {})}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
        </label>
        {/* A finger can't hover to find out that the photo can be changed. */}
        {shown ? (
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 hidden items-center gap-1.5 rounded-[var(--radius-control)] bg-ink/85 px-3 py-1.5 text-[0.8125rem] font-semibold text-ink-foreground pointer-coarse:flex">
            <IconImagePlus className="size-4" />
            {busy ? "…" : words.upload}
          </span>
        ) : null}
      </div>
      {removed ? <input form={form} type="hidden" name={`${name}Remove`} value="1" /> : null}
      <div className={`flex items-center gap-2 ${uploadsOnly && !shown ? "" : "mt-2"}`}>
        {uploadsOnly ? null : <Input form={form} name={`${name}Url`} defaultValue={current ?? ""} key={current ?? ""} aria-label={words.url} placeholder={words.url} className="sm:h-9! sm:text-sm!" />}
        {shown ? (
          <button
            type="button"
            aria-label={words.remove}
            title={words.remove}
            className={`${buttonClass("ghost", "sm")} px-2.5!`}
            onClick={() => {
              if (file.current) file.current.value = "";
              setPreview(null);
              setRemoved(true);
            }}
          >
            <IconTrash className="size-4.5" />
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-[0.8125rem] font-semibold text-danger">
          {error}
        </p>
      ) : (
        <p className="mt-1.5 text-[0.8125rem] leading-snug text-muted-foreground">{words.hint}</p>
      )}
    </fieldset>
  );
}

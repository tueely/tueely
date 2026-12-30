// A photo inside something bigger, such as a tile of a page's section. It's
// uploaded as soon as it's chosen, and only its address is kept.
import { useId, useState, type ReactNode } from "react";
import { Field, IconButton, IconImagePlus, IconTrash, Input, shrinkPhoto } from "../ui/index.js";
import { useAdminFrame, useAdminWords } from "./parts.js";

/** Sends a photo and gives its address. Throws an Error with words for whoever chose it, or an empty one when there are none. `address` is the admin frame's `upload`. */
export async function uploadPhoto(file: File, address: string): Promise<string> {
  const body = new FormData();
  body.set("photo", await shrinkPhoto(file));
  const response = await fetch(address, { method: "POST", body });
  const answer = (await response.json().catch(() => ({}))) as { url?: string; message?: string };
  if (!answer.url) throw new Error(answer.message ?? "");
  return answer.url;
}

export interface PhotoPickerProps {
  /** Its address. Empty for none. */
  readonly photo: string;
  readonly photoAlt: string;
  readonly onChange: (next: { readonly photo?: string; readonly photoAlt?: string }) => void;
  /** Read out with the button: "Photo". */
  readonly label: string;
  /** Fields that go beside it, over the words for people who can't see it. */
  readonly children?: ReactNode;
}

export function PhotoPicker({ photo, photoAlt, onChange, label, children }: PhotoPickerProps) {
  const word = useAdminWords();
  const upload = useAdminFrame()?.upload;
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file || !upload) return;
    setBusy(true);
    setProblem(null);
    try {
      onChange({ photo: await uploadPhoto(file, upload) });
    } catch (error) {
      setProblem((error instanceof Error && error.message) || word("core.editor.uploadFailed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
      <div>
        <div
          onDragOver={(event) => {
            // A row being dragged past isn't a photo.
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            if (event.dataTransfer.files.length === 0) return;
            event.preventDefault();
            setOver(false);
            void choose(event.dataTransfer.files[0]);
          }}
          className={`relative aspect-[4/3] overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border ${over ? "border-ring bg-primary-soft" : photo ? "border-border" : "border-dashed border-muted-foreground/40 bg-card"}`}
        >
          {photo ? <img src={photo} alt="" className="absolute inset-0 size-full object-cover" /> : null}
          <label
            htmlFor={id}
            className={`absolute inset-0 grid cursor-pointer place-items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-4 has-[:focus-visible]:outline-ring ${
              photo ? "bg-ink/55 text-ink-foreground opacity-0 transition-opacity hover:opacity-100 has-[:focus-visible]:opacity-100" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="grid justify-items-center gap-1.5 text-sm font-semibold">
              <IconImagePlus className={`size-6 ${busy ? "animate-pulse" : ""}`} />
              {label}
            </span>
            <input id={id} type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy || !upload} className="sr-only" onChange={(event) => void choose(event.target.files?.[0])} />
          </label>
          {photo ? (
            <IconButton aria-label={word("core.photo.remove")} onClick={() => onChange({ photo: "" })} className="absolute! right-1.5 top-1.5 min-h-8! bg-card! text-foreground hover:bg-muted!">
              <IconTrash className="size-4" />
            </IconButton>
          ) : null}
        </div>
        {problem ? (
          <p role="alert" className="mt-1.5 text-[0.8125rem] font-semibold leading-snug text-danger">
            {problem}
          </p>
        ) : null}
      </div>
      <div className="grid content-start gap-4">
        {children}
        {photo ? (
          <Field label={word("core.photo.alt")}>
            {(ids) => <Input {...ids} value={photoAlt} onChange={(event) => onChange({ photoAlt: event.target.value })} onKeyDown={stay} maxLength={200} />}
          </Field>
        ) : null}
      </div>
    </div>
  );
}

/** For a box whose form is the whole page: pressing Enter in it shouldn't save everything. */
export const stay = (event: React.KeyboardEvent) => {
  if (event.key === "Enter") event.preventDefault();
};

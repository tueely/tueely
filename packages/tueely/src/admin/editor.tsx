// A box to write in, for posts and pages: plain text with a few marks
// (Markdown), buttons that add them, photos dropped straight in, and a
// preview of exactly what the site will show.
import { useCallback, useId, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { IconBold, IconHeading2, IconHeading3, IconImagePlus, IconItalic, IconLink, IconList, IconListOrdered, IconQuote, Markdown, shrinkPhoto } from "../ui/index.js";
import { useAdminFrame, useAdminWords } from "./parts.js";

export interface MarkdownEditorProps {
  readonly name: string;
  readonly label: string;
  readonly defaultValue: string;
  readonly hint?: string;
  readonly error?: string | undefined;
  readonly placeholder?: string;
  readonly rows?: number;
  readonly maxLength?: number;
  readonly required?: boolean;
  /** Told as it's typed, for a word count or a "not saved" note. */
  readonly onChange?: (text: string) => void;
}

export function MarkdownEditor({ name, label, defaultValue, hint, error, placeholder, rows = 18, maxLength = 100_000, required, onChange }: MarkdownEditorProps) {
  const word = useAdminWords();
  const upload = useAdminFrame()?.upload;
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const change = (next: string) => {
    setText(next);
    onChange?.(next);
  };

  /** Puts text in place of what's selected, so that undo still works, and selects part of it. */
  const insert = useCallback((replacement: string, from: number, to: number, select?: readonly [number, number]) => {
    const area = box.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(from, to);
    // The one way to change a text box that keeps the browser's undo. Every browser still has it.
    if (!document.execCommand("insertText", false, replacement)) {
      area.setRangeText(replacement, from, to, "end");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (select) area.setSelectionRange(from + select[0], from + select[1]);
  }, []);

  /** Marks around the selected words: **bold**. Pressed again, takes them off. */
  const around = (mark: string, sample: string) => {
    const area = box.current;
    if (!area) return;
    const { selectionStart: from, selectionEnd: to, value } = area;
    const chosen = value.slice(from, to);
    if (value.slice(from - mark.length, from) === mark && value.slice(to, to + mark.length) === mark) {
      insert(chosen, from - mark.length, to + mark.length, [0, chosen.length]);
      return;
    }
    const inner = chosen || sample;
    insert(`${mark}${inner}${mark}`, from, to, [mark.length, mark.length + inner.length]);
  };

  /** A mark at the start of every selected line. Pressed again, takes them off. */
  const lines = (mark: (index: number) => string, pattern: RegExp) => {
    const area = box.current;
    if (!area) return;
    const { value } = area;
    const from = value.lastIndexOf("\n", area.selectionStart - 1) + 1;
    const end = value.indexOf("\n", area.selectionEnd);
    const to = end === -1 ? value.length : end;
    const rowsOf = value.slice(from, to).split("\n");
    const off = rowsOf.every((row) => pattern.test(row));
    const plain = rowsOf.map((row) => row.replace(/^(#{1,6} |[-*] |\d+\. |> )/, ""));
    const next = off ? plain : plain.map((row, index) => mark(index) + row);
    const joined = next.join("\n");
    insert(joined, from, to, [0, joined.length]);
  };

  const link = () => {
    const area = box.current;
    if (!area) return;
    const { selectionStart: from, selectionEnd: to, value } = area;
    const chosen = value.slice(from, to) || word("core.editor.linkText");
    insert(`[${chosen}](https://)`, from, to, [chosen.length + 3, chosen.length + 11]);
  };

  const addPhotos = async (files: readonly File[]) => {
    const photos = files.filter((file) => file.type.startsWith("image/"));
    const area = box.current;
    if (!area || !upload || photos.length === 0) return;
    for (const photo of photos) {
      setNote(word("core.editor.uploading"));
      const at = area.selectionEnd;
      try {
        const body = new FormData();
        body.set("photo", await shrinkPhoto(photo));
        const response = await fetch(upload, { method: "POST", body });
        const answer = (await response.json()) as { url?: string; message?: string };
        if (!answer.url) throw new Error(answer.message ?? "");
        const alt = word("core.editor.photoAlt");
        const before = at > 0 && !area.value.slice(0, at).endsWith("\n\n") ? "\n\n" : "";
        insert(`${before}![${alt}](${answer.url})\n\n`, at, at, [before.length + 2, before.length + 2 + alt.length]);
        setNote(word("core.editor.photoHint"));
      } catch (problem) {
        setNote(problem instanceof Error && problem.message ? problem.message : word("core.editor.uploadFailed"));
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "b") around("**", word("core.editor.bold"));
    else if (key === "i") around("*", word("core.editor.italic"));
    else if (key === "k") link();
    else return;
    event.preventDefault();
  };
  const onPaste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files];
    if (files.length === 0) return;
    event.preventDefault();
    void addPhotos(files);
  };
  const onDrop = (event: DragEvent) => {
    if (event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    void addPhotos([...event.dataTransfer.files]);
  };

  const tools: ReadonlyArray<{ readonly key: string; readonly icon: ReactNode; readonly run: () => void }> = [
    { key: "heading", icon: <IconHeading2 />, run: () => lines(() => "## ", /^## /) },
    { key: "subheading", icon: <IconHeading3 />, run: () => lines(() => "### ", /^### /) },
    { key: "bold", icon: <IconBold />, run: () => around("**", word("core.editor.bold")) },
    { key: "italic", icon: <IconItalic />, run: () => around("*", word("core.editor.italic")) },
    { key: "link", icon: <IconLink />, run: link },
    { key: "list", icon: <IconList />, run: () => lines(() => "- ", /^- /) },
    { key: "numbers", icon: <IconListOrdered />, run: () => lines((index) => `${index + 1}. `, /^\d+\. /) },
    { key: "quote", icon: <IconQuote />, run: () => lines(() => "> ", /^> /) },
  ];
  const tab = (on: boolean) => `cursor-pointer rounded-[min(var(--radius-control),0.5rem)] px-3 py-1.5 text-sm font-semibold ${on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`;
  const tool = "grid size-9 cursor-pointer place-items-center rounded-[min(var(--radius-control),0.5rem)] text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className={`overflow-clip rounded-[min(var(--radius-card),0.875rem)] border bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20 ${error ? "border-danger" : "border-border"}`}>
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-2 py-1.5">
          <div role="toolbar" aria-label={word("core.editor.tools")} className="flex flex-wrap">
            {tools.map((entry) => (
              <button key={entry.key} type="button" disabled={preview} aria-label={word(`core.editor.${entry.key}`)} title={word(`core.editor.${entry.key}`)} className={tool} onClick={entry.run}>
                {entry.icon}
              </button>
            ))}
            {upload ? (
              <button type="button" disabled={preview} aria-label={word("core.editor.photo")} title={word("core.editor.photo")} className={tool} onClick={() => picker.current?.click()}>
                <IconImagePlus />
              </button>
            ) : null}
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
          </div>
          <div className="flex rounded-[min(var(--radius-control),0.625rem)] bg-muted p-1">
            <button type="button" aria-pressed={!preview} className={tab(!preview)} onClick={() => setPreview(false)}>
              {word("core.editor.write")}
            </button>
            <button type="button" aria-pressed={preview} className={tab(preview)} onClick={() => setPreview(true)}>
              {word("core.editor.preview")}
            </button>
          </div>
        </div>
        <textarea
          ref={box}
          id={id}
          name={name}
          value={text}
          rows={rows}
          maxLength={maxLength}
          required={required}
          placeholder={placeholder}
          hidden={preview}
          spellCheck
          onChange={(event) => change(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onDrop={onDrop}
          {...(error ? { "aria-invalid": true } : {})}
          aria-describedby={`${id}-hint`}
          className="block w-full resize-y bg-transparent px-5 py-4 text-base leading-relaxed outline-none placeholder:text-muted-foreground/60"
        />
        {preview ? (
          <div className="min-h-72 px-5 py-6 sm:px-8">{text.trim() ? <Markdown text={text} className="max-w-2xl" /> : <p className="text-muted-foreground">{word("core.editor.empty")}</p>}</div>
        ) : null}
      </div>
      <p id={`${id}-hint`} role="status" className={`mt-1.5 text-[0.8125rem] leading-snug ${error ? "font-semibold text-danger" : "text-muted-foreground"}`}>
        {error ?? note ?? hint ?? word("core.editor.hint")}
      </p>
    </div>
  );
}

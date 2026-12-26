// A field that takes a file of any size: it's sent in parts while the rest
// of the form is filled in, with how far it's got, and the form only carries
// its address. The action reads it with readFileField.
import { useId, useRef, useState, type DragEvent } from "react";
import type { FileKind } from "../server/index.js";
import { Button, IconButton, IconFileText, IconHeadphones, IconTrash, IconUpload, Input } from "../ui/index.js";
import { fillWords, useAdminFrame, useAdminWords } from "./parts.js";

/** What a file picker offers for each kind. The server looks at what's in the file. */
const ACCEPT: Readonly<Record<FileKind, string>> = {
  sound: "audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav",
  document: ".pdf,.doc,.docx,.odt,application/pdf",
  photo: "image/jpeg,image/png,image/webp",
};

export interface UploadedFile {
  readonly url: string;
  readonly name: string;
  readonly size: number;
  readonly type: string;
}

export interface UploadOptions {
  /** The admin frame's `uploadFile`. */
  readonly address: string;
  readonly kinds: readonly FileKind[];
  /** Told as it goes, from 0 to 1. */
  readonly onProgress?: (share: number) => void;
  /** Stops it. What was sent is deleted. */
  readonly signal?: AbortSignal;
}

/** Sends a file in parts and gives its address. Throws an Error with words for whoever chose it, or an empty one when there are none. */
export async function uploadFile(file: File, { address, kinds, onProgress, signal }: UploadOptions): Promise<UploadedFile> {
  const post = async <T,>(fields: Record<string, string | string[]>): Promise<T> => {
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) for (const entry of [value].flat()) body.append(name, entry);
    const response = await fetch(address, { method: "POST", body, ...(signal ? { signal } : {}) });
    const answer = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) throw new Error(answer.message ?? "");
    return answer;
  };
  const { id, part } = await post<{ id: string; part: number }>({ intent: "start", name: file.name, size: String(file.size) });
  try {
    const etags: string[] = [];
    for (let at = 0, number = 1; at < file.size; at += part, number++) {
      const query = new URLSearchParams({ file: id, part: String(number), kinds: kinds.join(",") });
      etags.push(await sendPart(`${address}?${query}`, file.slice(at, at + part), signal, (sent) => onProgress?.((at + sent) / file.size)));
    }
    return await post<UploadedFile>({ intent: "finish", id, etag: etags });
  } catch (error) {
    void fetch(address, { method: "POST", body: new URLSearchParams({ intent: "stop", id }) }).catch(() => {});
    throw error;
  }
}

/** One part, once more if the connection drops. fetch can't say how much it has sent, so this is the older way. */
async function sendPart(address: string, part: Blob, signal: AbortSignal | undefined, onSent: (bytes: number) => void): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const { status, body } = await new Promise<{ status: number; body: string }>((done, fail) => {
      const request = new XMLHttpRequest();
      request.open("POST", address);
      request.setRequestHeader("Content-Type", "application/octet-stream");
      request.upload.onprogress = (event) => onSent(event.loaded);
      request.onload = () => done({ status: request.status, body: request.responseText });
      request.onerror = () => done({ status: 0, body: "" });
      request.onabort = () => fail(new DOMException("Stopped", "AbortError"));
      signal?.addEventListener("abort", () => request.abort(), { once: true });
      if (signal?.aborted) request.abort();
      else request.send(part);
    });
    let answer: { etag?: string; message?: string } = {};
    try {
      answer = JSON.parse(body) as typeof answer;
    } catch {
      // Not from the site itself: a connection that dropped, or something in between.
    }
    if (status === 200 && answer.etag !== undefined) return answer.etag;
    if (answer.message || attempt >= 3) throw new Error(answer.message ?? "");
    await new Promise((wait) => setTimeout(wait, attempt * 1500));
  }
}

/** How long a recording is, in whole seconds. Null when this browser can't tell. */
export function soundLength(file: File): Promise<number | null> {
  return new Promise((done) => {
    const address = URL.createObjectURL(file);
    const sound = new Audio();
    const finish = (seconds: number | null) => {
      URL.revokeObjectURL(address);
      done(seconds);
    };
    sound.preload = "metadata";
    sound.onloadedmetadata = () => finish(Number.isFinite(sound.duration) ? Math.round(sound.duration) : null);
    sound.onerror = () => finish(null);
    window.setTimeout(() => finish(null), 15_000);
    sound.src = address;
  });
}

export interface FileFieldProps {
  /** The form gets `<name>Url`. */
  readonly name: string;
  readonly label: string;
  readonly kinds: readonly FileKind[];
  /** Its address now, or null. */
  readonly current: string | null;
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
  /** Set when the form is another part of the page. */
  readonly form?: string | undefined;
  /** Told when another one has been chosen, or it's removed. */
  readonly onFile?: (file: UploadedFile | null, chosen: File | null) => void;
}

const nameIn = (address: string) => decodeURIComponent(address.split(/[?#]/)[0]!.split("/").at(-1) ?? "") || address;

export function FileField({ name, label, kinds, current, hint, error, form, onFile }: FileFieldProps) {
  const word = useAdminWords();
  const address = useAdminFrame()?.uploadFile;
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const stop = useRef<AbortController | null>(null);
  const [url, setUrl] = useState(current ?? "");
  const [going, setGoing] = useState<{ readonly name: string; readonly share: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const Icon = kinds.includes("sound") ? IconHeadphones : IconFileText;
  const wrong = problem ?? error;

  const send = async (file: File | undefined) => {
    if (!file || !address) return;
    setProblem(null);
    setGoing({ name: file.name, share: 0 });
    stop.current = new AbortController();
    try {
      const done = await uploadFile(file, { address, kinds, signal: stop.current.signal, onProgress: (share) => setGoing({ name: file.name, share }) });
      setUrl(done.url);
      onFile?.(done, file);
      // For the note that asks before leaving with something unsaved.
      picker.current?.form?.dispatchEvent(new Event("input", { bubbles: true }));
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name === "AbortError")) setProblem((failure instanceof Error && failure.message) || word("core.file.failed"));
    } finally {
      setGoing(null);
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void send(event.dataTransfer.files[0]);
  };

  return (
    <div className="grid min-w-0 gap-2">
      <span id={`${id}-label`} className="text-sm font-semibold">
        {label}
      </span>
      <input ref={picker} type="file" hidden {...(form ? { form } : {})} accept={kinds.map((kind) => ACCEPT[kind]).join(",")} onChange={(event) => (void send(event.target.files?.[0]), (event.target.value = ""))} />
      {going ? (
        <div role="status" className="grid gap-3 rounded-[min(var(--radius-card),0.875rem)] border border-border bg-muted px-4 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0 truncate text-sm font-medium">{fillWords(word("core.file.uploading"), { name: going.name, percent: Math.floor(going.share * 100) })}</span>
            <Button type="button" tone="ghost" size="sm" onClick={() => stop.current?.abort()}>
              {word("core.file.stop")}
            </Button>
          </div>
          <span className="h-1.5 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.max(2, going.share * 100)}%` }} />
          </span>
        </div>
      ) : url ? (
        <div className="flex items-center gap-3 rounded-[min(var(--radius-card),0.875rem)] border border-border py-2 pl-3.5 pr-2">
          <Icon className="size-5 shrink-0 text-muted-foreground" />
          <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium underline-offset-4 hover:underline">
            {nameIn(url)}
          </a>
          <IconButton aria-label={word("core.file.remove")} title={word("core.file.remove")} onClick={() => (setUrl(""), onFile?.(null, null))}>
            <IconTrash className="size-4.5" />
          </IconButton>
        </div>
      ) : (
        <button
          type="button"
          aria-describedby={`${id}-hint`}
          onClick={() => picker.current?.click()}
          onDragOver={(event) => (event.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer items-center justify-center gap-2.5 rounded-[min(var(--radius-card),0.875rem)] border-2 border-dashed px-4 py-6 text-[0.9375rem] font-medium transition-colors ${over ? "border-primary bg-primary-soft" : "border-border text-muted-foreground hover:border-muted-foreground/60 hover:text-foreground"}`}
        >
          <IconUpload className="size-5 shrink-0" />
          {word("core.file.choose")}
        </button>
      )}
      <Input name={`${name}Url`} {...(form ? { form } : {})} value={url} onChange={(event) => setUrl(event.target.value)} aria-label={word("core.file.url")} placeholder="https://" maxLength={1000} className={url.startsWith("/media/") ? "hidden" : ""} />
      <p id={`${id}-hint`} className={`text-[0.8125rem] leading-snug ${wrong ? "font-semibold text-danger" : "text-muted-foreground"}`} {...(wrong ? { role: "alert" } : {})}>
        {wrong ?? hint}
      </p>
    </div>
  );
}

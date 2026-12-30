// Many recordings sent at once, one after another, each added to the
// page as it arrives.
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useFetcher } from "react-router";
import { fillWords, soundLength, uploadFile, useAdminFrame } from "../../admin/index.js";
import { Button, IconClose, IconHeadphones } from "../../ui/index.js";

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export interface UploadsProps {
  /** Told when it starts and when the last one is in, so the page can ask before it's left. */
  readonly onBusy: (isBusy: boolean) => void;
  readonly words: Readonly<Record<string, string>>;
}

export function Uploads({ onBusy, words: w }: UploadsProps) {
  const address = useAdminFrame()?.uploadFile;
  const fetcher = useFetcher();
  const picker = useRef<HTMLInputElement>(null);
  const waiting = useRef<File[]>([]);
  const stop = useRef<AbortController | null>(null);
  const [going, setGoing] = useState<{ readonly name: string; readonly done: number; readonly total: number; readonly share: number } | null>(null);
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [over, setOver] = useState(false);
  const isBusy = going !== null;

  useEffect(() => onBusy(isBusy), [isBusy, onBusy]);
  useEffect(() => () => stop.current?.abort(), []);

  const add = async (files: Iterable<File>) => {
    if (!address) return;
    // In the order of their names, which are often numbers: 2 before 10.
    waiting.current.push(...[...files].sort((a, b) => byName.compare(a.name, b.name)));
    if (stop.current) {
      setGoing((now) => (now ? { ...now, total: now.done + 1 + waiting.current.length } : now));
      return;
    }
    const { signal } = (stop.current = new AbortController());
    setFailed([]);
    for (let done = 0, file = waiting.current.shift(); file; done++, file = waiting.current.shift()) {
      const { name } = file;
      setGoing({ name, done, total: done + 1 + waiting.current.length, share: 0 });
      try {
        const seconds = await soundLength(file);
        const sent = await uploadFile(file, { address, kinds: ["sound"], signal, onProgress: (share) => setGoing((now) => (now ? { ...now, share } : now)) });
        await fetcher.submit({ intent: "upload", name, url: sent.url, type: sent.type, size: String(sent.size), seconds: String(seconds ?? "") }, { method: "post" });
      } catch (error) {
        if (signal.aborted) break;
        setFailed((others) => [...others, fillWords(w["channels.admin.failed"]!, { name, why: error instanceof Error ? error.message : "" }).trim()]);
      }
    }
    waiting.current = [];
    stop.current = null;
    setGoing(null);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void add(event.dataTransfer.files);
  };

  return (
    <div className="grid gap-3">
      <input ref={picker} type="file" multiple hidden accept="audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav" onChange={(event) => (void add([...(event.target.files ?? [])]), (event.target.value = ""))} />
      <button
        type="button"
        onClick={() => picker.current?.click()}
        onDragOver={(event) => (event.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer items-center justify-center gap-3 rounded-[min(var(--radius-card),0.875rem)] border-2 border-dashed px-4 py-8 font-semibold transition-colors ${over ? "border-primary bg-primary-soft" : "border-border hover:border-muted-foreground/60 hover:bg-muted"}`}
      >
        <IconHeadphones className="size-5.5 shrink-0" />
        {w["channels.admin.drop"]}
      </button>
      {going ? (
        <div role="status" className="grid gap-3 rounded-[min(var(--radius-card),0.875rem)] bg-muted px-4 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0 truncate text-sm font-medium">{fillWords(w["channels.admin.sending"]!, { done: going.done + 1, total: going.total, name: going.name })}</span>
            <Button type="button" tone="ghost" size="sm" onClick={() => stop.current?.abort()}>
              {w["channels.admin.stop"]}
            </Button>
          </div>
          <span className="h-1.5 overflow-hidden rounded-full bg-border">
            <span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${Math.max(2, ((going.done + going.share) / going.total) * 100)}%` }} />
          </span>
        </div>
      ) : null}
      {failed.length > 0 ? (
        <ul role="alert" className="grid gap-1 text-sm font-semibold text-danger">
          {failed.map((line, index) => (
            <li key={index} className="flex items-start gap-2">
              <IconClose className="mt-0.5 size-4 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

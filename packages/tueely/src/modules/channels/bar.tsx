// The player along the bottom of the page. On a phone it's what plays and a
// button to stop it; the rest is in the panel that opens from it, which on
// a wide screen has the list of what's next.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Button,
  buttonClass,
  IconButton,
  IconClose,
  IconExternalLink,
  IconPause,
  IconPlay,
  IconQueue,
  IconRepeatOne,
  IconRotateBack,
  IconRotateForward,
  IconSkipBack,
  IconSkipForward,
  Sheet,
  useStuckHeight,
} from "../../ui/index.js";
import { BACK, close, FORWARD, next, play, previous, seek, setRepeats, setSpeed, skip, SPEEDS, toggle, usePlayer, type Player, type PlayerTrack } from "./player.js";
import { Cover, type PlayerWords } from "./ui.js";

const PANEL = "player";
/** How many of what's next are listed. */
const LISTED = 60;

/** "4:05" */
function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const pair = (value: number) => String(value).padStart(2, "0");
  return whole >= 3600 ? `${Math.floor(whole / 3600)}:${pair(Math.floor((whole % 3600) / 60))}:${pair(whole % 60)}` : `${Math.floor(whole / 60)}:${pair(whole % 60)}`;
}

export default function Bar({ words: w }: { readonly words: PlayerWords }) {
  const player = usePlayer();
  const bar = useRef<HTMLElement>(null);
  const track = player.queue[player.index];
  const isThere = track !== undefined;

  // What else sticks to the bottom, such as the cart on a phone, sits on top of it.
  useStuckHeight(bar, "--player-height", isThere);

  if (!track) return null;
  const share = Math.min(1, player.at / (player.seconds ?? track.seconds ?? Infinity));
  return (
    <section ref={bar} aria-label={w["channels.player"]} className="tone-ink sticky bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[0.1875rem] bg-muted md:hidden">
        <span className="block h-full bg-primary" style={{ width: `${share * 100}%` }} />
      </span>
      <div className="site-width flex items-center gap-x-4 py-3 md:grid md:grid-cols-[minmax(0,1fr)_minmax(20rem,1.5fr)_minmax(0,1fr)] md:gap-x-8">
        <button type="button" popoverTarget={PANEL} className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left md:flex-none">
          <Cover title={track.page.title} image={track.page.image ? { src: track.page.image, alt: "" } : null} className="w-12 shrink-0 rounded-[min(var(--radius-photo),0.5rem)]! md:w-14" />
          <span className="min-w-0">
            <span className="block truncate font-semibold leading-snug group-hover:underline">{track.title}</span>
            <span className="block truncate text-sm text-muted-foreground">{player.hasFailed ? w["channels.player.failed"] : track.page.title}</span>
          </span>
          <span className="sr-only">{w["channels.player.open"]}</span>
        </button>

        <div className="hidden min-w-0 gap-x-4 md:grid">
          <Controls player={player} words={w} />
          <Seek player={player} track={track} words={w} />
        </div>

        <div className="flex shrink-0 items-center justify-end">
          <Speed player={player} words={w} className="hidden lg:block" />
          <IconButton aria-label={w["channels.player.queue"]} title={w["channels.player.queue"]} popoverTarget={PANEL} className="hidden! md:inline-flex!">
            <IconQueue />
          </IconButton>
          <PlayPause player={player} words={w} className="mr-1 size-12 md:hidden" />
          <IconButton aria-label={w["channels.player.close"]} title={w["channels.player.close"]} onClick={close}>
            <IconClose />
          </IconButton>
        </div>
      </div>
      <Panel player={player} track={track} words={w} />
    </section>
  );
}

function PlayPause({ player, words: w, className }: { readonly player: Player; readonly words: PlayerWords; readonly className?: string }) {
  const isOn = player.state !== "paused";
  const Icon = isOn ? IconPause : IconPlay;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={w[isOn ? "channels.pause" : "channels.play"]}
      aria-busy={player.state === "loading"}
      className={`grid shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground transition-[background-color,opacity] hover:bg-primary-hover aria-busy:opacity-70 ${className ?? ""}`}
    >
      <Icon className={`size-[42%] fill-current ${isOn ? "" : "translate-x-[6%]"}`} />
    </button>
  );
}

function Controls({ player, words: w, big = false }: { readonly player: Player; readonly words: PlayerWords; readonly big?: boolean }) {
  const icon = big ? "size-7" : "size-5";
  const skipping = "relative";
  const by = (seconds: number) => <span aria-hidden="true" className={`type-figures absolute inset-0 grid place-items-center pt-px font-bold ${big ? "text-[0.5625rem]" : "text-[0.4375rem]"}`}>{seconds}</span>;
  return (
    <div className={`flex items-center justify-center ${big ? "gap-3" : "gap-1"}`}>
      <IconButton aria-label={w["channels.player.previous"]} title={w["channels.player.previous"]} onClick={previous}>
        <IconSkipBack className={`${icon} fill-current`} />
      </IconButton>
      <IconButton aria-label={w["channels.player.back"]} title={w["channels.player.back"]} onClick={() => skip(-BACK)}>
        <span className={skipping}>
          <IconRotateBack className={big ? "size-8" : "size-6"} />
          {by(BACK)}
        </span>
      </IconButton>
      <PlayPause player={player} words={w} className={big ? "size-20" : "mx-1.5 size-11"} />
      <IconButton aria-label={w["channels.player.forward"]} title={w["channels.player.forward"]} onClick={() => skip(FORWARD)}>
        <span className={skipping}>
          <IconRotateForward className={big ? "size-8" : "size-6"} />
          {by(FORWARD)}
        </span>
      </IconButton>
      <IconButton aria-label={w["channels.player.next"]} title={w["channels.player.next"]} disabled={player.index >= player.queue.length - 1} onClick={next}>
        <IconSkipForward className={`${icon} fill-current`} />
      </IconButton>
    </div>
  );
}

/** The line. It follows what plays, except while someone has hold of it. */
function Seek({ player, track, words: w }: { readonly player: Player; readonly track: PlayerTrack; readonly words: PlayerWords }) {
  const [held, setHeld] = useState<number | null>(null);
  const length = player.seconds ?? track.seconds ?? 0;
  const at = Math.min(held ?? player.at, length || Infinity);
  // Rounded, as it is in the list: a recording can't be 1:01 there and 1:00 here.
  const whole = clock(Math.round(length));
  const letGo = () => {
    if (held === null) return;
    seek(held);
    setHeld(null);
  };
  return (
    <div className="type-figures flex items-center gap-3 text-[0.8125rem] font-medium">
      <span className="min-w-[4ch] text-right">{clock(at)}</span>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.floor(length))}
        step={1}
        value={Math.floor(at)}
        disabled={length === 0}
        onChange={(event) => setHeld(Number(event.target.value))}
        onPointerUp={letGo}
        onKeyUp={letGo}
        onBlur={letGo}
        aria-label={w["channels.player.place"]}
        aria-valuetext={w["channels.player.placeOf"].replace("{at}", clock(at)).replace("{length}", whole)}
        className="seek-line flex-1"
        style={{ "--at": `${length ? (at / length) * 100 : 0}%` } as React.CSSProperties}
      />
      <span className="min-w-[4ch]">{length ? whole : ""}</span>
    </div>
  );
}

function Speed({ player, words: w, className }: { readonly player: Player; readonly words: PlayerWords; readonly className?: string }) {
  return (
    <span className={className}>
      <select value={player.speed} onChange={(event) => setSpeed(Number(event.target.value))} aria-label={w["channels.player.speed"]} title={w["channels.player.speed"]} className="type-figures min-h-11 cursor-pointer appearance-none rounded-control bg-transparent px-3 text-center font-semibold hover:bg-muted [&>option]:bg-(--page-background,white) [&>option]:text-(--page-foreground)">
        {SPEEDS.map((speed) => (
          <option key={speed} value={speed}>
            {`${speed}×`}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Everything the player can do, and what's next. */
function Panel({ player, track, words: w }: { readonly player: Player; readonly track: PlayerTrack; readonly words: PlayerWords }) {
  const later = player.queue.slice(player.index + 1, player.index + 1 + LISTED);
  return (
    <Sheet id={PANEL} title={w["channels.player"]} closeLabel={w["channels.player.hide"]} className="tone-ink">
      <div className="px-6 pb-8 pt-7">
        <Cover title={track.page.title} image={track.page.image ? { src: track.page.image, alt: "" } : null} className="mx-auto w-[min(17rem,38dvh)]" />
        <p className="display-sm mt-6 [text-wrap:balance]">{track.title}</p>
        <p className="mt-1.5 text-muted-foreground">
          <Link to={track.page.href} className="underline-offset-4 hover:underline">
            {track.page.title}
          </Link>
          {track.credit ? <span className="block">{track.credit}</span> : null}
        </p>
        {player.hasFailed ? (
          <div role="alert" className="mt-6 grid justify-items-start gap-4 rounded-[min(var(--radius-card),0.875rem)] bg-muted p-5">
            <p className="font-medium">{w["channels.player.failed"]}</p>
            {track.elsewhere ? (
              <a href={track.elsewhere} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md")}>
                {w["channels.player.elsewhere"]}
                <IconExternalLink className="size-4.5" />
              </a>
            ) : null}
          </div>
        ) : null}
        <div className="mt-6 grid gap-5">
          <Seek player={player} track={track} words={w} />
          <Controls player={player} words={w} big />
          <div className="flex items-center justify-between">
            <Speed player={player} words={w} />
            <Button type="button" tone="ghost" size="sm" aria-pressed={player.repeats} onClick={() => setRepeats(!player.repeats)} aria-label={w["channels.player.repeat"]} title={w["channels.player.repeat"]} className="aria-pressed:bg-primary! aria-pressed:text-primary-foreground!">
              <IconRepeatOne className="size-5" />
            </Button>
          </div>
        </div>
      </div>
      {later.length > 0 ? (
        <div className="border-t border-border px-3 pb-8 pt-6">
          <p className="display-xs px-3 pb-2">{w["channels.player.queue"]}</p>
          <ol>
            {later.map((entry, index) => (
              <li key={entry.id}>
                <button type="button" onClick={() => play(player.queue, player.index + 1 + index)} className="flex w-full cursor-pointer items-baseline gap-4 rounded-control px-3 py-3 text-left hover:bg-muted">
                  <span className="min-w-0 flex-1 truncate font-medium">{entry.title}</span>
                  {entry.seconds ? <span className="type-figures text-sm text-muted-foreground">{clock(entry.seconds)}</span> : null}
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </Sheet>
  );
}

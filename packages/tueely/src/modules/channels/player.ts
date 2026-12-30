// The player. There's one for the whole site, outside every page, so it
// carries on while people look around. Where they got to in each recording
// is kept in their browser, and nowhere else.
import { useSyncExternalStore } from "react";

/** A recording as the player takes it. */
export interface PlayerTrack {
  readonly id: string;
  readonly title: string;
  readonly credit: string;
  readonly src: string;
  /** How long it is, when that's known before it has loaded. */
  readonly seconds: number | null;
  /** Its own page. */
  readonly href: string;
  /** Where the site counts that someone listened. */
  readonly played: string;
  /** Where else it can be heard, for a browser that can't play it. */
  readonly elsewhere: string | null;
  readonly page: { readonly title: string; readonly href: string; readonly image: string | null; readonly paint: number; readonly initial: string };
}

export interface Player {
  /** What plays one after another. Empty when nothing is. */
  readonly queue: readonly PlayerTrack[];
  readonly index: number;
  readonly state: "playing" | "paused" | "loading";
  /** This browser can't play it, or the file is gone. */
  readonly hasFailed: boolean;
  /** Where it is, and how long it is, in seconds. */
  readonly at: number;
  readonly seconds: number | null;
  readonly speed: number;
  /** Starts again when it ends: to learn something by heart. */
  readonly repeats: boolean;
}

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const BACK = 15;
export const FORWARD = 30;

/** How much of a recording has to be heard before it counts. */
const COUNTS_AFTER = 20;
/** This close to the end it's been heard, and starts from the beginning next time. */
const NEARLY_OVER = 10;
/** How many recordings a browser remembers its place in. */
const REMEMBERS = 300;
const KEY = "tueely.player";

/** Where someone got to in each recording, by its ID. HEARD when they reached the end. */
export type Places = Readonly<Record<string, number>>;
export const HEARD = -1;

interface Kept {
  readonly places: Places;
  readonly speed: number;
}

const NOTHING: Player = Object.freeze({ queue: Object.freeze([]), index: 0, state: "paused", hasFailed: false, at: 0, seconds: null, speed: 1, repeats: false });
const NO_PLACES: Places = Object.freeze({});

let player: Player = NOTHING;
let kept: Kept | null = null;
let sound: HTMLAudioElement | null = null;
/** Where to begin once the file says how long it is. */
let startAt = 0;
let heard = 0;
let lastTime = 0;
let isCounted = false;
const listeners = new Set<() => void>();

const tell = () => {
  for (const listener of listeners) listener();
};
const set = (next: Partial<Player>) => {
  player = { ...player, ...next };
  tell();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** What the browser remembers, checked: someone may have changed it, or a later version written it. */
export function readKept(raw: string | null): Kept {
  try {
    const value = JSON.parse(raw ?? "") as { places?: unknown; speed?: unknown };
    const places = Object.entries(typeof value.places === "object" && value.places !== null ? value.places : {}).filter((entry): entry is [string, number] => typeof entry[1] === "number" && (entry[1] > 0 || entry[1] === HEARD));
    return { places: Object.fromEntries(places), speed: SPEEDS.find((speed) => speed === value.speed) ?? 1 };
  } catch {
    return { places: NO_PLACES, speed: 1 };
  }
}

function remembered(): Kept {
  if (!kept) {
    try {
      kept = readKept(window.localStorage.getItem(KEY));
    } catch {
      kept = readKept(null);
    }
  }
  return kept;
}

function remember(next: Partial<Kept>): void {
  kept = { ...remembered(), ...next };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Kept until the page is closed.
  }
  tell();
}

/** Where they are now goes last, so the oldest are forgotten first. */
export function withPlace(places: Places, id: string, at: number): Places {
  const others = Object.entries(places).filter(([other]) => other !== id);
  return Object.fromEntries([...others.slice(Math.max(0, others.length - REMEMBERS + 1)), [id, at]]);
}

const current = () => player.queue[player.index] ?? null;

function keepPlace(): void {
  const track = current();
  if (!track || !sound || startAt > 0) return;
  const at = Math.floor(sound.currentTime);
  if (at < 5) return;
  const isOver = Number.isFinite(sound.duration) && sound.duration - at <= NEARLY_OVER;
  remember({ places: withPlace(remembered().places, track.id, isOver ? HEARD : at) });
}

function element(): HTMLAudioElement {
  if (sound) return sound;
  const made = new Audio();
  sound = made;
  made.preload = "auto";
  const length = () => {
    if (Number.isFinite(made.duration)) set({ seconds: made.duration });
  };
  made.addEventListener("loadedmetadata", () => {
    if (startAt > 0) made.currentTime = startAt;
    startAt = 0;
    length();
  });
  made.addEventListener("durationchange", length);
  made.addEventListener("playing", () => set({ state: "playing", hasFailed: false }));
  made.addEventListener("waiting", () => set({ state: "loading" }));
  made.addEventListener("pause", () => {
    set({ state: "paused" });
    keepPlace();
  });
  made.addEventListener("timeupdate", () => {
    const passed = made.currentTime - lastTime;
    lastTime = made.currentTime;
    // Only what was listened to: a jump along the line isn't.
    if (passed > 0 && passed < 2) heard += passed;
    const track = current();
    if (track && !isCounted && heard >= Math.min(COUNTS_AFTER, (made.duration || COUNTS_AFTER * 2) / 2)) {
      isCounted = true;
      navigator.sendBeacon?.(track.played);
    }
    const at = Math.floor(made.currentTime);
    if (startAt === 0 && at !== Math.floor(player.at)) {
      set({ at: made.currentTime });
      if (at % 5 === 0) keepPlace();
      tellPlace();
    }
  });
  made.addEventListener("ended", () => {
    keepPlace();
    if (player.repeats) {
      made.currentTime = 0;
      start();
    } else if (player.index < player.queue.length - 1) load(player.index + 1);
    else set({ state: "paused" });
  });
  made.addEventListener("error", () => {
    // Taking the file away says so too.
    if (made.getAttribute("src")) set({ state: "paused", hasFailed: true });
  });
  window.addEventListener("pagehide", keepPlace);
  offerKeys();
  return made;
}

function start(): void {
  element()
    .play()
    .catch((error: unknown) => {
      // Another one was chosen before this began, or the browser wants a press first.
      if (error instanceof DOMException && error.name === "AbortError") return;
      set({ state: "paused" });
    });
}

function load(index: number, from?: number): void {
  const track = player.queue[index];
  if (!track) return;
  const made = element();
  const place = from ?? remembered().places[track.id] ?? 0;
  startAt = Math.max(0, place);
  heard = 0;
  lastTime = 0;
  isCounted = false;
  set({ index, at: startAt, seconds: track.seconds, state: "loading", hasFailed: false });
  made.src = track.src;
  made.defaultPlaybackRate = player.speed;
  made.playbackRate = player.speed;
  start();
  if ("mediaSession" in navigator) {
    const { title, image } = track.page;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.credit || title, ...(image ? { artwork: [{ src: new URL(image, window.location.href).href }] } : {}) });
  }
}

/** The keys on a keyboard and a headset, and the player on a phone's locked screen. */
function offerKeys(): void {
  if (!("mediaSession" in navigator)) return;
  const keys: Partial<Record<MediaSessionAction, (details: MediaSessionActionDetails) => void>> = {
    play: () => start(),
    pause: () => pause(),
    seekbackward: (details) => skip(-(details.seekOffset ?? BACK)),
    seekforward: (details) => skip(details.seekOffset ?? FORWARD),
    seekto: (details) => seek(details.seekTime ?? 0),
    previoustrack: () => previous(),
    nexttrack: () => next(),
  };
  for (const [key, act] of Object.entries(keys)) {
    try {
      navigator.mediaSession.setActionHandler(key as MediaSessionAction, act);
    } catch {
      // A key this browser doesn't know.
    }
  }
}

function tellPlace(): void {
  if (!sound || !("mediaSession" in navigator) || !Number.isFinite(sound.duration)) return;
  try {
    navigator.mediaSession.setPositionState({ duration: sound.duration, position: Math.min(sound.currentTime, sound.duration), playbackRate: sound.playbackRate });
  } catch {
    // Only for show.
  }
}

const lists = new Map<string, Promise<readonly PlayerTrack[]>>();

/** Everything on a page that plays, by its address. Asked for once; when that fails, there's nothing in it. */
export function everyTrack(address: string): Promise<readonly PlayerTrack[]> {
  const known = lists.get(address);
  if (known) return known;
  const asked = fetch(address)
    .then(async (answer) => (answer.ok ? ((await answer.json()) as { readonly tracks: readonly PlayerTrack[] }).tracks : Promise.reject(new Error(`${answer.status}`))))
    .catch(() => {
      lists.delete(address);
      return [];
    });
  lists.set(address, asked);
  return asked;
}

/** What comes after the one that's playing, and before it, once the rest of its page is there. */
async function fill(address: string): Promise<void> {
  const queue = await everyTrack(address);
  // Something else may have been chosen meanwhile.
  const index = queue.findIndex((track) => track.id === current()?.id);
  if (index >= 0 && queue.length > player.queue.length) set({ queue, index });
}

/**
 * Plays one of these, and then the ones after it. Pressed again on what's
 * playing, it pauses. `all` is where the rest are, when these aren't
 * everything on their page: this one starts, and they follow.
 */
export function play(queue: readonly PlayerTrack[], index: number, all: string | null = null): void {
  const track = queue[index];
  if (!track) return;
  if (current()?.id === track.id) {
    // Started where it was by itself, and pressed where there's more: now those come after it.
    if (queue.length > player.queue.length) set({ queue, index });
    toggle();
  } else {
    keepPlace();
    player = { ...player, queue, speed: remembered().speed };
    load(index);
  }
  if (all) void fill(all);
}

export function toggle(): void {
  if (!current()) return;
  if (player.hasFailed) load(player.index);
  else if (element().paused) start();
  else pause();
}

export function pause(): void {
  sound?.pause();
}

export function seek(seconds: number): void {
  if (!sound || !current()) return;
  const end = Number.isFinite(sound.duration) ? sound.duration : (player.seconds ?? seconds);
  const at = Math.min(Math.max(0, seconds), Math.max(0, end - 0.5));
  if (sound.readyState === 0) startAt = at;
  else sound.currentTime = at;
  set({ at });
}

export const skip = (by: number) => seek((sound?.currentTime ?? 0) + by);

export function next(): void {
  keepPlace();
  if (player.index < player.queue.length - 1) load(player.index + 1);
}

/** Back to the start of this one, or to the one before when it has only just begun. */
export function previous(): void {
  if ((sound?.currentTime ?? 0) > 4 || player.index === 0) seek(0);
  else load(player.index - 1);
}

export function setSpeed(speed: number): void {
  const known = SPEEDS.find((entry) => entry === speed) ?? 1;
  if (sound) sound.playbackRate = sound.defaultPlaybackRate = known;
  set({ speed: known });
  remember({ speed: known });
}

export const setRepeats = (repeats: boolean) => set({ repeats });

/** Stops, and puts the player away. */
export function close(): void {
  keepPlace();
  if (sound) {
    sound.pause();
    sound.removeAttribute("src");
    sound.load();
  }
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  set({ ...NOTHING, speed: player.speed });
}

/** What's playing, for any component on the site. */
export const usePlayer = (): Player =>
  useSyncExternalStore(
    subscribe,
    () => player,
    () => NOTHING,
  );

/** Where whoever is looking got to in each recording. Empty until the page has loaded. */
export const usePlaces = (): Places =>
  useSyncExternalStore(
    subscribe,
    () => remembered().places,
    () => NO_PLACES,
  );

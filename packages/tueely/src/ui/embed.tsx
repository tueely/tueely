// What someone put on another site, shown here: a video, a post, a file. The
// other site isn't asked for anything until a visitor presses, so opening a
// page tells it nothing about them. What an address leads to is worked out
// in core/embeds.ts.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { embedHeight, serviceOf, type Embed } from "../core/index.js";
import { buttonClass } from "./form.js";
import { IconExternalLink, IconFacebook, IconFileText, IconGlobe, IconInstagram, IconPlay, IconSend, IconVideo, IconWhatsApp, IconYouTube, type IconComponent } from "./icons.js";

/** Words for one: `wordsFor(site.t, EMBED_WORDS)`. */
export const EMBED_WORDS = ["core.embed.play", "core.embed.show", "core.embed.open", "core.embed.video", "core.embed.post", "core.embed.sound", "core.embed.file", "core.embed.loads"] as const;
export type EmbedWords = Readonly<Record<(typeof EMBED_WORDS)[number], string>>;

const EmbedContext = createContext<EmbedWords | null>(null);

/** Lets every text inside it show what its links lead to. The site's frame has it around the page. */
export function EmbedProvider({ words, children }: { readonly words: EmbedWords; readonly children: ReactNode }) {
  return <EmbedContext value={words}>{children}</EmbedContext>;
}

/** The page's words for them, or null where a link stays a link, such as in an email. */
export const useEmbedWords = (): EmbedWords | null => useContext(EmbedContext);

const ICONS: Readonly<Record<string, IconComponent>> = { YouTube: IconYouTube, Vimeo: IconVideo, TikTok: IconVideo, Instagram: IconInstagram, Facebook: IconFacebook, Telegram: IconSend, WhatsApp: IconWhatsApp, "Google Drive": IconFileText, "Google Docs": IconFileText, Zoom: IconVideo, "Google Meet": IconVideo };

/** The mark of the site an address is on, or a globe. */
export const serviceIcon = (address: string): IconComponent => ICONS[serviceOf(address)] ?? IconGlobe;

const named = (text: string, service: string) => text.replaceAll("{service}", service);
const FRAME = "autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write";

export interface EmbedBoxProps {
  /** Its address, as someone copied it. */
  readonly href: string;
  /** From readEmbed(href). null for one that can only be followed. */
  readonly embed: Embed | null;
  /** What it is, when that's known. */
  readonly title?: string;
  /** A picture to show before it's loaded, instead of the other site's. */
  readonly poster?: string | null;
  /** Default: the page's. */
  readonly words?: EmbedWords;
  readonly className?: string;
}

/** A video with its picture and a button to play it, or a card for anything else. Pressed, it's shown in its place. */
export function EmbedBox({ href, embed, title = "", poster = embed?.poster, words, className }: EmbedBoxProps) {
  const ofPage = useEmbedWords();
  const w = words ?? ofPage;
  const [isOn, setOn] = useState(false);
  if (!w) return null;
  const service = embed?.service ?? serviceOf(href);
  const isVideo = embed?.kind === "video";
  if (embed && (isOn || (isVideo && poster)))
    return (
      <div data-embed={(embed.ratio ?? 0) > 1 ? "wide" : ""} className={className}>
        {isOn ? <Frame embed={embed} title={title || named(w[`core.embed.${embed.kind}`], service)} /> : <PosterButton src={poster ?? null} ratio={embed.ratio} label={title ? `${w["core.embed.play"]}: ${title}` : w["core.embed.play"]} onPress={() => setOn(true)} />}
      </div>
    );
  const Icon = serviceIcon(href);
  return (
    <div className={`rounded-[min(var(--radius-card),1.25rem)] border border-border p-5 sm:p-6 ${className ?? ""}`} data-embed="">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-primary in-[.tone-ink]:bg-primary in-[.tone-ink]:text-primary-foreground">
          <Icon className="size-6" />
        </span>
        <div className="min-w-0 flex-1 self-center">
          <p className="text-lg font-bold leading-snug [overflow-wrap:anywhere]">{title || (embed ? named(w[`core.embed.${embed.kind}`], service) : service)}</p>
          <p className="truncate text-[0.9375rem] text-muted-foreground">{href.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "")}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5">
        {embed ? (
          <button type="button" onClick={() => setOn(true)} className={buttonClass("primary", "md")}>
            {isVideo ? <IconPlay className="size-[1.15em] fill-current" /> : null}
            {w[isVideo ? "core.embed.play" : "core.embed.show"]}
          </button>
        ) : null}
        <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass(embed ? "outline" : "primary", "md")}>
          {named(w["core.embed.open"], service)}
          <IconExternalLink className="size-4.5" />
        </a>
      </div>
      {embed ? <p className="mt-4 text-sm leading-snug text-muted-foreground">{named(w["core.embed.loads"], service)}</p> : null}
    </div>
  );
}

/** A picture with a button to play in the middle of it. */
export function PosterButton({ src, ratio = 16 / 9, label, onPress, className }: { readonly src: string | null; readonly ratio?: number | null; readonly label: string; readonly onPress: () => void; readonly className?: string | undefined }) {
  // It may have failed before the page's code was here to be told.
  const [isGone, setGone] = useState(false);
  const picture = useRef<HTMLImageElement>(null);
  useEffect(() => setGone(picture.current !== null && picture.current.complete && picture.current.naturalWidth === 0), [src]);
  return (
    <button type="button" onClick={onPress} aria-label={label} className={`group relative block w-full cursor-pointer overflow-hidden rounded-photo bg-(--page-ink) ${className ?? ""}`} style={shape(ratio)}>
      {src && !isGone ? <img ref={picture} src={src} alt="" loading="lazy" decoding="async" onError={() => setGone(true)} className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]" /> : null}
      <span className="absolute left-1/2 top-1/2 grid size-18 -translate-1/2 place-items-center rounded-full bg-(--page-primary) text-(--page-primary-foreground) transition-transform group-hover:scale-105 sm:size-24">
        <IconPlay className="ml-[6%] size-1/2 fill-current" />
      </span>
    </button>
  );
}

/** A tall one is no wider than a phone, or it wouldn't fit in the window. */
const shape = (ratio: number | null) => ({ aspectRatio: String(ratio ?? 16 / 9), ...(ratio && ratio < 1 ? { maxWidth: "23rem" } : {}) });

function Frame({ embed, title }: { readonly embed: Embed; readonly title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (embed.ratio !== null) return;
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const said = embedHeight(event.data);
      if (said) setHeight(said);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [embed.ratio]);
  const isPost = embed.ratio === null;
  return (
    <iframe
      ref={frame}
      src={embed.src}
      title={title}
      allow={FRAME}
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      // Another site's post is drawn for a light page, whatever this one is.
      className={`block w-full border-0 ${isPost ? "max-w-[34rem] rounded-[min(var(--radius-card),1rem)] bg-white [color-scheme:light]" : "rounded-photo bg-(--page-ink)"}`}
      style={isPost ? { height: height ?? 560 } : shape(embed.ratio)}
    />
  );
}

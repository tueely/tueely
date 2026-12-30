/**
 * What an address on another site leads to, and how a page here can show it:
 * a video on YouTube, a post on Instagram, a file on Google Drive. It's for
 * what someone has already put somewhere else, so they only give its address.
 *
 * Nothing is loaded from the other site until a visitor asks for it: see
 * <Embed> in "tueely/ui". An address that isn't known here stays a link.
 */
export type EmbedKind = "video" | "post" | "sound" | "file";

export interface Embed {
  /** The other site's name, which is the same in every language. */
  readonly service: string;
  readonly kind: EmbedKind;
  /** What the frame shows. */
  readonly src: string;
  /** Its width for its height. null for one that's as tall as what's in it, and says so once it has loaded. */
  readonly ratio: number | null;
  /** A picture of it that this site passes on, for before it's loaded. */
  readonly poster: string | null;
}

/** Sites a link often goes to that can't be shown here, for their names. */
const NAMES: Readonly<Record<string, string>> = {
  "whatsapp.com": "WhatsApp",
  "wa.me": "WhatsApp",
  "t.me": "Telegram",
  "telegram.me": "Telegram",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "youtube-nocookie.com": "YouTube",
  "vimeo.com": "Vimeo",
  "instagram.com": "Instagram",
  "facebook.com": "Facebook",
  "fb.watch": "Facebook",
  "tiktok.com": "TikTok",
  "x.com": "X",
  "twitter.com": "X",
  "threads.com": "Threads",
  "threads.net": "Threads",
  "linkedin.com": "LinkedIn",
  "drive.google.com": "Google Drive",
  "docs.google.com": "Google Docs",
  "forms.gle": "Google Forms",
  "archive.org": "Internet Archive",
  "zoom.us": "Zoom",
  "meet.google.com": "Google Meet",
};

const WIDE = 16 / 9;
const TALL = 9 / 16;

function read(address: string): { readonly url: URL; readonly host: string; readonly parts: readonly string[] } | null {
  if (!/^https?:\/\//i.test(address)) return null;
  try {
    const url = new URL(address);
    return { url, host: url.hostname.toLowerCase().replace(/^(www|m|mobile|web|mbasic)\./, ""), parts: url.pathname.split("/").filter(Boolean) };
  } catch {
    return null;
  }
}

/** What to call where an address leads: "YouTube", or its domain, "example.com". Empty when it isn't on another site. */
export function serviceOf(address: string): string {
  const host = read(address)?.host ?? "";
  const known = Object.keys(NAMES).find((name) => host === name || host.endsWith(`.${name}`));
  return known ? NAMES[known]! : host;
}

/** The ID in a video's address on YouTube, as people copy it. Null for any other address. */
export function youtubeId(address: string): string | null {
  const at = read(address);
  if (!at || !["youtu.be", "youtube.com", "youtube-nocookie.com"].includes(at.host)) return null;
  const [first = "", second = ""] = at.parts;
  const id = at.host === "youtu.be" ? first : ["embed", "shorts", "live", "v"].includes(first) ? second : at.url.searchParams.get("v");
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** How to show what's at an address, or null when all there is to do is follow it. */
export function readEmbed(address: string): Embed | null {
  const at = read(address);
  if (!at) return null;
  const { url, host, parts } = at;
  const [first = "", second = "", third = ""] = parts;
  const service = serviceOf(address);
  const post = (src: string): Embed => ({ service, kind: "post", src, ratio: null, poster: null });
  switch (host) {
    case "youtube.com":
    case "youtu.be":
    case "youtube-nocookie.com": {
      const id = youtubeId(address);
      if (id) {
        const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
        return { service, kind: "video", src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ""}`, ratio: first === "shorts" ? TALL : WIDE, poster: `/media/youtube/${id}.jpg` };
      }
      const list = url.searchParams.get("list");
      return list && /^[\w-]{12,64}$/.test(list) ? { service, kind: "video", src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&autoplay=1&rel=0`, ratio: WIDE, poster: null } : null;
    }
    case "vimeo.com":
    case "player.vimeo.com": {
      const place = parts.findIndex((part) => /^\d{5,}$/.test(part));
      if (place === -1) return null;
      // One that isn't listed has a second part, without which it won't play.
      const key = url.searchParams.get("h") ?? parts[place + 1] ?? "";
      return { service, kind: "video", src: `https://player.vimeo.com/video/${parts[place]}?autoplay=1&dnt=1${/^[0-9a-f]{6,}$/.test(key) ? `&h=${key}` : ""}`, ratio: WIDE, poster: `/media/vimeo/${parts[place]}.jpg` };
    }
    case "tiktok.com": {
      const id = second === "video" || second === "photo" ? third : "";
      return /^\d{15,22}$/.test(id) ? { service, kind: "video", src: `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0`, ratio: TALL, poster: null } : null;
    }
    case "instagram.com": {
      // "/p/<code>/", and also "/<name>/reel/<code>/".
      const place = parts.findIndex((part) => ["p", "reel", "reels", "tv"].includes(part));
      const code = place === -1 ? "" : (parts[place + 1] ?? "");
      return /^[\w-]{5,40}$/.test(code) ? post(`https://www.instagram.com/${parts[place] === "p" ? "p" : "reel"}/${code}/embed/captioned/`) : null;
    }
    case "threads.com":
    case "threads.net":
      return /^@[\w.]{1,40}$/.test(first) && second === "post" && /^[\w-]{5,40}$/.test(third) ? post(`https://www.threads.com/${first}/post/${third}/embed`) : null;
    case "facebook.com":
    case "fb.watch": {
      const isVideo = host === "fb.watch" || ["watch", "reel"].includes(first) || parts.includes("videos");
      const isPost = parts.includes("posts") || parts.includes("photos") || ["photo", "photo.php", "permalink.php", "story.php"].includes(first) || first === "share";
      const href = encodeURIComponent(url.href);
      if (isVideo) return { service, kind: "video", src: `https://www.facebook.com/plugins/video.php?href=${href}&show_text=false&autoplay=true`, ratio: first === "reel" ? TALL : WIDE, poster: null };
      return isPost ? post(`https://www.facebook.com/plugins/post.php?href=${href}&show_text=true&width=500`) : null;
    }
    case "x.com":
    case "twitter.com":
      return second === "status" && /^\d{2,22}$/.test(third) ? post(`https://platform.twitter.com/embed/Tweet.html?id=${third}&dnt=true`) : null;
    case "t.me":
    case "telegram.me": {
      // "/s/<channel>/<number>" is the same post, on the page a browser opens. "/c/…" is a private one, which only members see.
      const [name = "", number = ""] = first === "s" ? parts.slice(1) : parts;
      return /^[a-z]\w{3,31}$/i.test(name) && /^\d{1,10}$/.test(number) ? post(`https://t.me/${name}/${number}?embed=1&mode=tme`) : null;
    }
    case "linkedin.com": {
      const urn = /urn:li:(activity|share|ugcPost):\d{10,25}/.exec(decode(url.pathname))?.[0] ?? (/-(activity|share|ugcPost)-(\d{10,25})/.exec(url.pathname) ?? []).slice(1).join(":");
      return urn ? post(`https://www.linkedin.com/embed/feed/update/${urn.startsWith("urn:") ? urn : `urn:li:${urn}`}`) : null;
    }
    case "drive.google.com": {
      const file = /^\/file\/(?:u\/\d+\/)?d\/([\w-]{20,80})/.exec(url.pathname)?.[1] ?? (["open", "uc"].includes(first) ? url.searchParams.get("id") : null);
      if (file && /^[\w-]{20,80}$/.test(file)) return { service, kind: "file", src: `https://drive.google.com/file/d/${file}/preview`, ratio: 4 / 3, poster: null };
      const folder = /^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{20,80})/.exec(url.pathname)?.[1];
      return folder ? { service, kind: "file", src: `https://drive.google.com/embeddedfolderview?id=${folder}#list`, ratio: 4 / 3, poster: null } : null;
    }
    case "docs.google.com": {
      const [, type, id] = /^\/(document|presentation|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]{20,80})/.exec(url.pathname) ?? [];
      return type && id ? { service, kind: "file", src: `https://docs.google.com/${type}/d/${id}/${type === "presentation" ? "embed" : "preview"}`, ratio: type === "presentation" ? WIDE : 4 / 3, poster: null } : null;
    }
    case "archive.org":
      return first === "details" && /^[\w.-]{2,100}$/.test(second) ? { service, kind: "file", src: `https://archive.org/embed/${second}`, ratio: 4 / 3, poster: null } : null;
    default:
      return null;
  }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** "90", "90s" or "1m30s" in seconds. */
function seconds(text: string | null): number {
  const [, hours, minutes, rest] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text ?? "") ?? [];
  return Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(rest ?? 0);
}

/** How tall a post in a frame says it is, from what its site sends once it has loaded. Each has its own way to say it. */
export function embedHeight(data: unknown): number | null {
  let said: unknown = data;
  if (typeof said === "string") {
    try {
      said = JSON.parse(said);
    } catch {
      return null;
    }
  }
  const at = (value: unknown, ...path: readonly (string | number)[]) => path.reduce<unknown>((inner, key) => (typeof inner === "object" && inner !== null ? (inner as Record<string | number, unknown>)[key] : undefined), value);
  const height = typeof said === "number" ? said : (at(said, "details", "height") ?? at(said, "twttr.embed", "params", 0, "height") ?? (at(said, "event") === "resize" ? at(said, "height") : undefined));
  return typeof height === "number" && height > 40 && height < 6000 ? Math.ceil(height) : null;
}

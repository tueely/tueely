/**
 * The wall of sayings: quotes and reminders from every page that has them,
 * each on a card of its own. Whatever day somebody comes there's one for
 * today: the newest when it's new, and otherwise another one each day, the
 * way a calendar on the wall goes on with nobody writing it.
 */
import { beginningOf, dateFormat, daysBetween, localDate, markdownText, type PicturePage, type ResolvedSite } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { listPosts, type ChannelPage, type ChannelPost } from "./posts.js";
import { quoteLength, readQuote } from "./quotes.js";
import { pageHref, postView, type PostView } from "./views.js";

/** One of them, for its card and its own page. */
export interface SayingView extends Pick<PostView, "id" | "href" | "name" | "date" | "from" | "elsewhere" | "tags"> {
  /** Who's heard, before the words. Plain text, and so is `by`. */
  readonly lead: string;
  /** In markdown. */
  readonly words: string;
  /** Who said it and where it's written, under them. */
  readonly by: string;
  /** How much there is to find room for. */
  readonly length: number;
  /** One that's a picture, or comes with one. It's shown whole: there may be words in it. */
  readonly photo: PostView["photos"][number] | null;
}

export function sayingView(site: ResolvedSite, page: ChannelPage, post: ChannelPost): SayingView {
  const { id, href, name, date, from, elsewhere, tags, photos } = postView(site, page, post);
  const quote = readQuote(post);
  const [photo] = photos;
  return {
    id,
    href,
    name,
    date,
    from,
    elsewhere,
    tags,
    ...quote,
    // A recording or a file has nothing to read but its name.
    words: quote.words || (photo ? "" : name),
    length: Math.max(1, quoteLength(quote)),
    photo: photo ? { ...photo, alt: photo.alt || (quote.words ? "" : name) } : null,
  };
}

/** What a card has room for. The rest is on its own page. */
const ROOM = 640;

export interface CardView extends Omit<SayingView, "words"> {
  /** Each paragraph as it's written, with its own lines. */
  readonly words: readonly string[];
  /** There's more of it. */
  readonly isCut: boolean;
}

/** The words of a card aren't marked up: they're as big as a sign already. */
export function cardView(saying: SayingView): CardView {
  const words = beginningOf(saying.words, ROOM);
  const paragraphs = words.split(/\n\s*\n/).map((paragraph) =>
    paragraph
      .split("\n")
      .map((line) => markdownText(line))
      .filter(Boolean)
      .join("\n"),
  );
  return { ...saying, words: paragraphs.filter(Boolean), length: Math.min(saying.length, ROOM * 1.3), isCut: words.length < saying.words.length };
}

/** What's on a picture of it. The wall's address is printed on it: nobody would type its own. */
export const sayingPicture = (site: ResolvedSite, page: ChannelPage, { lead, words, by, photo }: SayingView): PicturePage => ({ path: pageHref(site, page), title: "", line: lead, text: words, by, photos: [photo?.src] });

/** How long the newest is the one for today, in days. */
const NEW = 1;

export interface TodaysQuery {
  /** Only from this page. */
  readonly page?: ChannelPage | null;
  readonly now?: number;
}

/** The one for today, and what day that is. null while there are none. */
export async function sayingForToday(db: Database, { site: { timezone, locale } }: Pick<ResolvedSite, "site">, { page = null, now = Date.now() }: TodaysQuery = {}): Promise<{ readonly post: ChannelPost; readonly isNewest: boolean; readonly date: string } | null> {
  const at = (offset: number) => listPosts(db, page, { look: "quotes", sort: "newest", limit: 1, offset });
  const { posts: [newest], total } = await at(0);
  if (!newest) return null;
  const today = localDate(now, timezone);
  const isNew = daysBetween(localDate(Date.parse(newest.postedAt), timezone), today) <= NEW;
  const turn = isNew ? 0 : ((daysBetween("2020-01-01", today) % total) + total) % total;
  const post = turn === 0 ? newest : (await at(turn)).posts[0]!;
  return { post, isNewest: turn === 0, date: dateFormat(locale, { month: "long", day: "numeric", timeZone: timezone }).format(now) };
}

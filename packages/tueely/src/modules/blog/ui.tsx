// import { LeadPost, PostCards, PostRows, PostTitles } from "tueely/blog/ui"
// Posts in lists: the newest one big and the rest in rows, all as cards, or
// only their titles by month. For the blog's own pages, the home page, and a
// site's own.
import { useId } from "react";
import { Link } from "react-router";
import { coverSize, Photo } from "../../ui/index.js";
import type { PostView } from "./server.js";

/** The one to read first, with a big photo. */
export function LeadPost({ post, priority = false, className }: { readonly post: PostView; readonly priority?: boolean; readonly className?: string }) {
  return (
    <article className={`group relative grid items-center gap-x-14 gap-y-6 ${post.cover ? "lg:grid-cols-[1.4fr_1fr]" : ""} ${className ?? ""}`}>
      {post.cover ? <Photo priority={priority} src={post.cover.src} alt={post.cover.alt} className="aspect-[3/2] rounded-photo" /> : null}
      <div className="max-w-2xl">
        <p className="text-muted-foreground">
          <time dateTime={post.time}>{post.date}</time>
        </p>
        <h2 className="display-lg mt-3">
          <Link to={post.href} prefetch="intent" className="decoration-[0.06em] underline-offset-[0.12em] after:absolute after:inset-0 group-hover:underline">
            {post.title}
          </Link>
        </h2>
        {post.excerpt ? <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{post.excerpt}</p> : null}
        <PostFoot post={post} className="mt-5" />
      </div>
    </article>
  );
}

/** The rest: the date, what it says, and its photo at the end of the row. */
export function PostRows({ posts, className }: { readonly posts: readonly PostView[]; readonly className?: string }) {
  return (
    <ul className={`border-t-2 border-foreground ${className ?? ""}`}>
      {posts.map((post) => (
        <li key={post.id}>
          <article className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-b border-border py-7 sm:gap-x-10 lg:grid-cols-[11rem_minmax(0,1fr)_auto]">
            <p className="col-span-2 mb-2 text-muted-foreground lg:col-span-1 lg:pt-1">
              <time dateTime={post.time}>{post.date}</time>
            </p>
            <div className="max-w-2xl">
              <h3 className="text-xl font-bold leading-snug sm:text-2xl">
                <Link to={post.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                  {post.title}
                </Link>
              </h3>
              {post.excerpt ? <p className="mt-2 line-clamp-3 leading-relaxed text-muted-foreground">{post.excerpt}</p> : null}
              <PostFoot post={post} className="mt-3" />
            </div>
            {post.cover ? <Photo src={post.cover.src} alt="" className="aspect-square w-22 self-start rounded-[min(var(--radius-photo),1rem)] sm:aspect-[3/2] sm:w-52 lg:w-64" /> : null}
          </article>
        </li>
      ))}
    </ul>
  );
}

/** Cards with their photos, all lined up however long or short what's in them is. One without a photo has its title in that place, as big as a poster's. */
export function PostCards({ posts, className }: { readonly posts: readonly PostView[]; readonly className?: string }) {
  return (
    <ul className={`-mb-14 grid gap-x-7 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10 ${className ?? ""}`}>
      {posts.map((post) => {
        const link = (
          <Link to={post.href} prefetch="intent" className="decoration-[0.08em] underline-offset-[0.18em] after:absolute after:inset-0 group-hover:underline">
            {post.title}
          </Link>
        );
        return (
          <li key={post.id} className="row-span-2 grid grid-rows-subgrid gap-y-0 pb-14">
            <article className="group relative row-span-2 grid grid-rows-subgrid">
              {post.cover ? (
                <Photo src={post.cover.src} alt="" className="aspect-[3/2] rounded-photo" />
              ) : (
                <h3 className="flex aspect-[3/2] items-end overflow-hidden rounded-photo bg-primary-soft p-6 [container-type:size]">
                  <span className="type-display text-balance leading-[0.98] [overflow-wrap:anywhere]" style={{ fontSize: coverSize(post.title) }}>
                    {link}
                  </span>
                </h3>
              )}
              <div className="flex flex-col pt-5">
                <p className="text-[0.9375rem] text-muted-foreground">
                  <time dateTime={post.time}>{post.date}</time>
                </p>
                {post.cover ? <h3 className="mt-1.5 text-pretty text-xl font-bold leading-snug">{link}</h3> : null}
                {post.excerpt ? <p className={`${post.cover ? "mt-2" : "mt-1.5"} line-clamp-3 leading-relaxed text-muted-foreground`}>{post.excerpt}</p> : null}
                <PostFoot post={post} className="mt-auto pt-4" />
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

/** Only their titles, under each month. `under` is what the page is called: a month of that name needs no heading. */
export function PostTitles({ posts, under, className }: { readonly posts: readonly PostView[]; readonly under?: string; readonly className?: string }) {
  const months = [...new Set(posts.map((post) => post.month))];
  return (
    <div className={`border-b-2 border-foreground ${className ?? ""}`}>
      {months.map((month) => (
        <section key={month} className={`border-t-2 border-foreground py-7 lg:py-9 ${month === under ? "" : "grid gap-x-12 gap-y-4 lg:grid-cols-[17rem_minmax(0,1fr)]"}`}>
          {month === under ? null : <h2 className="display-sm self-start lg:sticky lg:top-clear">{month}</h2>}
          <ul className="divide-y divide-border">
            {posts
              .filter((post) => post.month === month)
              .map((post) => (
                <li key={post.id} className="group relative grid gap-x-8 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline lg:first:pt-1.5">
                  <h3 className="text-pretty text-lg font-bold leading-snug sm:text-xl">
                    <Link to={post.href} prefetch="intent" className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                      {post.title}
                    </Link>
                  </h3>
                  <p className="text-[0.9375rem] text-muted-foreground max-sm:mt-1">
                    <time dateTime={post.time}>{post.shortDate}</time>
                  </p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

interface ArchiveLink {
  readonly href: string;
  /** The one being looked at. */
  readonly isCurrent: boolean;
}

export interface ArchiveYear extends ArchiveLink {
  readonly year: string;
  readonly months: readonly (ArchiveLink & {
    /** "December". */
    readonly name: string;
    readonly posts: number;
    /** The whole of it, read out: "December 2026, 3 posts". */
    readonly label: string;
  })[];
}

/** Every month with posts in it, a row for each year. */
export function PostArchive({ title, years, className }: { readonly title: string; readonly years: readonly ArchiveYear[]; readonly className?: string }) {
  const id = useId();
  return (
    <nav aria-labelledby={id} className={className ?? ""}>
      <h2 id={id} className="display-md">
        {title}
      </h2>
      <ul className="mt-6 border-t-2 border-foreground">
        {years.map((year) => (
          <li key={year.year} className="grid gap-x-12 gap-y-3 border-b border-border py-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-baseline">
            <Link to={year.href} aria-current={year.isCurrent ? "page" : undefined} className="tap-box display-sm w-fit decoration-[0.08em] underline-offset-[0.15em] hover:underline aria-[current=page]:underline">
              {year.year}
            </Link>
            <ul className="flex flex-wrap gap-x-8 gap-y-2.5">
              {year.months.map((month) => (
                <li key={month.href}>
                  <Link to={month.href} aria-label={month.label} aria-current={month.isCurrent ? "page" : undefined} className="tap-box font-semibold decoration-2 underline-offset-4 hover:underline aria-[current=page]:underline">
                    {month.name} <span className="type-figures text-[0.9375rem] font-normal text-muted-foreground">{month.posts}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Its topic, who wrote it, and how long it takes. */
function PostFoot({ post, className }: { readonly post: PostView; readonly className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.9375rem] ${className ?? ""}`}>
      {post.topic ? (
        <Link to={post.topic.href} className="tap-box relative z-10 font-semibold underline-offset-4 hover:underline">
          {post.topic.name}
        </Link>
      ) : null}
      {post.author ? <span className="text-muted-foreground">{post.author}</span> : null}
      <span className="text-muted-foreground">{post.reading}</span>
    </p>
  );
}

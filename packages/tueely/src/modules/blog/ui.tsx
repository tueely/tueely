// import { LeadPost, PostRows } from "tueely/blog/ui"
// Posts in lists: the newest one big, the rest in rows. For the blog's own
// pages, the home page, and a site's own.
import { Link } from "react-router";
import { Photo } from "../../ui/index.js";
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

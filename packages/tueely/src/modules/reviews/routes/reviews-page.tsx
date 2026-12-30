// What people say, and a form to say it.
import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsUnder } from "../../../admin/index.js";
import { clientIp, formText, getPageMeta, getTueely, isBot, overLimit, sendMail } from "../../../server/index.js";
import { BotTrap, Button, Field, IconStar, Input, Notice, PageHeader, PAGE_TOP, TextArea, useAnswer, usePageTops } from "../../../ui/index.js";
import { REVIEWS_VOCABULARY } from "../index.js";
import { addReview, listReviews, reviewView } from "../server.js";
import { ReviewQuote } from "../ui.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { db, site, settings } = getTueely(context);
  const [reviews, open] = await Promise.all([listReviews(db), settings.get<boolean>("reviews.open")]);
  return {
    meta: getPageMeta(context, request, { title: site.t("reviews.title"), description: site.t("reviews.intro") }),
    title: site.t("reviews.title"),
    intro: site.t("reviews.intro"),
    empty: site.t("reviews.empty"),
    reviews: reviews.map((review) => reviewView(site, review)),
    open: open ?? true,
    ratings: [1, 2, 3, 4, 5].map((count) => (count === 1 ? site.t("reviews.write.star1") : site.t("reviews.write.stars", { count }))),
    words: wordsUnder(site.t, REVIEWS_VOCABULARY, "reviews.write."),
  };
}

export const handle = PAGE_TOP;

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  const tueely = getTueely(context);
  const { db, site, settings } = tueely;
  const form = await request.formData();
  if (isBot(form)) return { ok: true as const };
  if ((await settings.get<boolean>("reviews.open")) === false) return { ok: false as const, field: null, message: site.t("reviews.problem.closed") };
  if (await overLimit(db, { bucket: "reviews.write", key: clientIp(request), limit: 4, windowMinutes: 60 })) return { ok: false as const, field: null, message: site.t("reviews.problem.tooMany") };
  const result = await addReview(db, site, { name: formText(form, "name", 80), rating: formText(form, "rating", 1), text: formText(form, "text", 2000), email: formText(form, "email", 120) });
  if (!result.ok) return { ok: false as const, field: result.problem, message: site.t(`reviews.problem.${result.problem}`) };
  const { name, rating, text, email } = result.review;
  sendMail(tueely, "reviews.received", {
    values: { name },
    replyTo: email,
    rows: [{ label: site.t("reviews.mail.rating"), value: rating === null ? "" : site.t("reviews.stars", { count: rating }) }, { label: site.t("core.email"), value: email }],
    quote: text,
    href: site.admin ? site.href("reviews.admin") : undefined,
  });
  return { ok: true as const };
}

export default function ReviewsPage() {
  const { title, intro, empty, reviews, open, ratings, words } = useLoaderData<typeof loader>();
  const [lead, ...rest] = reviews;
  // Under a painted top another band of the brand colour would be one big block with it.
  const painted = usePageTops() === "painted";
  return (
    <main>
      <PageHeader flush title={title} intro={intro} />
      {lead ? (
        <section className={`py-14 lg:py-24 ${painted ? "bg-primary-soft" : "tone-brand"}`}>
          <div className="site-width">
            <ReviewQuote review={lead} size="lead" className="max-w-5xl" />
          </div>
        </section>
      ) : (
        <p className="site-width pb-4 text-lg text-muted-foreground">{empty}</p>
      )}
      <div className={`site-width section-pad grid items-start gap-x-16 gap-y-16 ${open ? "lg:grid-cols-[minmax(0,1fr)_25rem]" : ""}`}>
        {/* Columns rather than a grid: reviews are as long as they are. */}
        <div className={`gap-x-12 *:break-inside-avoid *:border-t-2 *:border-foreground *:pb-10 *:pt-6 sm:columns-2 ${open ? "" : "lg:columns-3"}`}>
          {rest.map((review) => (
            <ReviewQuote key={review.id} review={review} />
          ))}
        </div>
        {open ? (
          <aside id="write" className="rounded-card bg-muted p-6 sm:p-8 lg:sticky lg:top-clear">
            <WriteReview words={words} ratings={ratings} />
          </aside>
        ) : null}
      </div>
    </main>
  );
}

function WriteReview({ words: w, ratings }: { words: Awaited<ReturnType<typeof loader>>["words"]; ratings: readonly string[] }) {
  const result = useActionData<typeof action>();
  const answer = useAnswer(result);
  const sending = useNavigation().state === "submitting";
  const [rating, setRating] = useState(0);
  const [over, setOver] = useState(0);
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);
  if (result?.ok) {
    return (
      <div ref={answer} tabIndex={-1} className="outline-none">
        <h2 className="display-md">{w["reviews.write.doneTitle"]}</h2>
        <p className="mt-3 text-lg leading-relaxed">{w["reviews.write.done"]}</p>
      </div>
    );
  }
  return (
    <Form ref={answer} method="post" className="relative grid gap-5">
      <BotTrap />
      <h2 className="display-md">{w["reviews.write.title"]}</h2>
      {result && !result.field ? <Notice tone="danger">{result.message}</Notice> : null}
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{w["reviews.write.rating"]}</legend>
        <div className="-ml-1.5 flex" onPointerLeave={() => setOver(0)}>
          {ratings.map((label, index) => (
            <label key={label} onPointerEnter={() => setOver(index + 1)} className="cursor-pointer rounded-control p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-ring">
              <input type="radio" name="rating" value={index + 1} required checked={rating === index + 1} onChange={() => setRating(index + 1)} aria-label={label} className="sr-only" />
              <IconStar className={`size-8 transition-colors ${index < (over || rating) ? "fill-current" : "opacity-40"}`} />
            </label>
          ))}
        </div>
        {error("rating") ? (
          <p role="alert" className="mt-1 text-sm font-semibold text-danger">
            {error("rating")}
          </p>
        ) : null}
      </fieldset>
      <Field label={w["reviews.write.text"]} hint={w["reviews.write.textHint"]} error={error("text")}>
        {(ids) => <TextArea {...ids} name="text" rows={5} maxLength={2000} required />}
      </Field>
      <Field label={w["reviews.write.name"]} error={error("name")}>
        {(ids) => <Input {...ids} name="name" autoComplete="name" maxLength={80} required />}
      </Field>
      <Field label={w["reviews.write.email"]} hint={w["reviews.write.emailHint"]} error={error("email")}>
        {(ids) => <Input {...ids} name="email" type="email" autoComplete="email" maxLength={120} />}
      </Field>
      <Button size="lg" disabled={sending}>
        {sending ? w["reviews.write.sending"] : w["reviews.write.send"]}
      </Button>
    </Form>
  );
}

// Reviews to read, those on the site, and those kept off it.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, FilterTabs, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { localDate } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, Disclosure, Field, Input, Select, Stars, TextArea } from "../../../ui/index.js";
import { REVIEWS_VOCABULARY } from "../index.js";
import { addReview, deleteReview, getReview, listReviews, replyToReview, REVIEW_STATUSES, reviewDate, setReviewFeatured, setReviewStatus, type ReviewStatus } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "reviews.manage");
  const { db, site } = getTueely(context);
  const asked = new URL(request.url).searchParams.get("view") as ReviewStatus | null;
  const view = asked && REVIEW_STATUSES.includes(asked) ? asked : "new";
  const [reviews, waiting] = await Promise.all([listReviews(db, view), db.prepare("SELECT COUNT(*) AS count FROM reviews_reviews WHERE status = 'new'").first<{ count: number }>()]);
  const href = site.href("reviews.admin");
  return {
    view,
    today: localDate(Date.now(), site.site.timezone),
    words: { title: site.t("reviews.title"), delete: site.t("core.admin.delete"), empty: site.t(`reviews.admin.none.${view}`), ...wordsUnder(site.t, REVIEWS_VOCABULARY, "reviews.admin.") },
    tabs: REVIEW_STATUSES.map((key) => ({ label: site.t(`reviews.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, active: key === view, count: key === "new" ? (waiting?.count ?? 0) : null })),
    reviews: reviews.map((review) => ({ ...review, date: reviewDate(site, review), stars: review.rating === null ? "" : site.t("reviews.stars", { count: review.rating }), from: review.source ? site.t("reviews.from", { source: review.source }) : null })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "reviews.manage");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "reviews", summary: site.t(`reviews.activity.${key}`, { name }) });
  if (intent === "add") {
    const added = await addReview(
      db,
      site,
      { name: formText(form, "name", 80), rating: formText(form, "rating", 1), text: formText(form, "text", 2000), source: formText(form, "source", 80), sourceUrl: formText(form, "sourceUrl", 500), saidOn: formText(form, "date", 10) },
      "shown",
    );
    if (!added.ok) return { ok: false as const, message: site.t(`reviews.problem.${added.problem}`) };
    await log("added", added.review.name);
    return { ok: true as const };
  }
  const review = await getReview(db, formText(form, "id", 40));
  if (!review) return { ok: false as const, message: site.t("core.admin.changedElsewhere") };
  if (intent === "shown" || intent === "hidden") {
    await setReviewStatus(db, review.id, intent);
    await log(intent, review.name);
  } else if (intent === "feature") await setReviewFeatured(db, review.id, form.get("on") === "1");
  else if (intent === "reply") {
    await replyToReview(db, review.id, formText(form, "reply", 1000));
    await log("reply", review.name);
  } else if (intent === "delete") {
    await deleteReview(db, review.id);
    await log("deleted", review.name);
  }
  return { ok: true as const };
}

export default function AdminReviews() {
  const { view, today, reviews, tabs, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <AdminPage title={w.title} description={w["reviews.admin.about"]}>
      <FilterTabs label={w.title} tabs={tabs} />
      <ActionNotice result={result && !result.ok ? result : null} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <AdminSection flush>
          {reviews.length === 0 ? <EmptyState>{w.empty}</EmptyState> : null}
          <ul>
            {reviews.map((review) => (
              <li key={review.id} id={review.id} className="grid scroll-mt-20 gap-3 target:bg-primary-soft border-b border-border px-5 py-5 last:border-0 sm:px-6">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {review.rating === null ? null : <Stars rating={review.rating} label={review.stars} />}
                  <span className="font-bold">{review.name}</span>
                  {review.date ? <span className="text-sm text-muted-foreground">{review.date}</span> : null}
                  {review.from ? <span className="text-sm text-muted-foreground">{review.from}</span> : null}
                  {review.isFeatured ? <Badge tone="accent">{w["reviews.admin.featured"]}</Badge> : null}
                </div>
                <p dir="auto" className="max-w-3xl whitespace-pre-line leading-relaxed">
                  {review.text}
                </p>
                {review.email ? (
                  <a href={`mailto:${review.email}`} className="tap-box w-fit break-all text-sm font-semibold underline-offset-4 hover:underline">
                    {review.email}
                  </a>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {view === "shown" ? null : (
                    <ActionButton tone="primary" fields={{ intent: "shown", id: review.id }}>
                      {w["reviews.admin.show"]}
                    </ActionButton>
                  )}
                  {view === "hidden" ? null : <ActionButton fields={{ intent: "hidden", id: review.id }}>{w["reviews.admin.hide"]}</ActionButton>}
                  {view === "shown" ? (
                    <ActionButton fields={{ intent: "feature", id: review.id, on: review.isFeatured ? "" : "1" }}>{review.isFeatured ? w["reviews.admin.unfeature"] : w["reviews.admin.feature"]}</ActionButton>
                  ) : null}
                  {view === "hidden" ? (
                    <ActionButton tone="danger" fields={{ intent: "delete", id: review.id }} confirm={fillWords(w["reviews.admin.deleteConfirm"], { name: review.name })}>
                      {w.delete}
                    </ActionButton>
                  ) : null}
                </div>
                {view === "hidden" ? null : (
                  <Disclosure label={w["reviews.admin.reply"]} open={review.reply !== ""} className="max-w-3xl">
                    <Form method="post" preventScrollReset className="mt-3 grid gap-3">
                      <input type="hidden" name="intent" value="reply" />
                      <input type="hidden" name="id" value={review.id} />
                      <Field label={w["reviews.admin.reply"]} hint={w["reviews.admin.replyHint"]}>
                        {(ids) => <TextArea {...ids} name="reply" rows={2} maxLength={1000} defaultValue={review.reply} />}
                      </Field>
                      <Button size="sm" tone="secondary" disabled={busy} className="w-fit">
                        {w["reviews.admin.saveReply"]}
                      </Button>
                    </Form>
                  </Disclosure>
                )}
              </li>
            ))}
          </ul>
        </AdminSection>
        <AdminSection title={w["reviews.admin.add"]} description={w["reviews.admin.addHint"]}>
          <Form key={reviews.length} method="post" className="grid gap-4">
            <input type="hidden" name="intent" value="add" />
            <Field label={w["reviews.admin.text"]}>{(ids) => <TextArea {...ids} name="text" rows={4} maxLength={2000} required />}</Field>
            <Field label={w["reviews.admin.name"]}>{(ids) => <Input {...ids} name="name" maxLength={80} required />}</Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={w["reviews.admin.rating"]}>
                {(ids) => (
                  <Select {...ids} name="rating" defaultValue="">
                    <option value="">{w["reviews.admin.noStars"]}</option>
                    {[5, 4, 3, 2, 1].map((count) => (
                      <option key={count}>{count}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={w["reviews.admin.date"]}>{(ids) => <Input {...ids} name="date" type="date" max={today} />}</Field>
            </div>
            <p className="-mt-2 text-sm text-muted-foreground">{w["reviews.admin.dateHint"]}</p>
            <Field label={w["reviews.admin.source"]}>{(ids) => <Input {...ids} name="source" maxLength={80} placeholder="Google" />}</Field>
            <Field label={w["reviews.admin.sourceUrl"]}>{(ids) => <Input {...ids} name="sourceUrl" type="url" maxLength={500} placeholder="https://" />}</Field>
            <Button tone="secondary" disabled={busy}>
              {w["reviews.admin.addIt"]}
            </Button>
          </Form>
        </AdminSection>
      </div>
    </AdminPage>
  );
}

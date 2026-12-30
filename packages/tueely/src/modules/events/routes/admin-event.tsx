// One event: what it is on the left, when and how people sign up on the right.
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, MarkdownEditor, PhotoField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { addDays, clockTime, localDate, localMinutes, minorToDecimal } from "../../../core/index.js";
import { editing, editingProblem, formInteger, formMoney, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff, staffPicture } from "../../../server/index.js";
import { Badge, Button, buttonClass, Field, IconExternalLink, IconUsers, Input, PictureButton, Select, TextArea } from "../../../ui/index.js";
import { EVENTS_VOCABULARY } from "../index.js";
import { copyEvent, deleteEvent, eventPicture, getEvent, saveEvent, setEventStatus, SIGNUPS, type BusinessEvent, type EventStatus, type Signup } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "event-form";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "events.edit");
  const { db, site } = getTueely(context);
  const { timezone, currency } = site.site;
  const isNew = params.id === "new";
  const found = isNew ? null : await getEvent(db, params.id ?? "");
  if (!isNew && !found) throw new Response(site.t("events.problem.notFound"), { status: 404 });
  const event: Omit<BusinessEvent, "id"> = found ?? {
    slug: "",
    title: "",
    summary: "",
    body: "",
    imageUrl: null,
    imageAlt: "",
    startsAt: "",
    endsAt: null,
    place: "",
    priceMinor: null,
    priceNote: "",
    signup: "here",
    signupUrl: null,
    capacity: null,
    maxParty: 6,
    status: "draft",
    coming: 0,
  };
  const clock = (instant: string) => clockTime(localMinutes(new Date(instant), timezone));
  return {
    id: found?.id ?? null,
    lock: found ? editing("events.event", found.id) : null,
    event,
    date: event.startsAt ? localDate(new Date(event.startsAt), timezone) : addDays(localDate(Date.now(), timezone), 14),
    starts: event.startsAt ? clock(event.startsAt) : "19:00",
    ends: event.endsAt ? clock(event.endsAt) : "",
    price: event.priceMinor ? minorToDecimal(event.priceMinor, currency) : "",
    currency,
    statusLabel: site.t(`events.status.${event.status}`),
    address: found && found.status !== "draft" ? site.href("events.event", { event: found.slug }) : null,
    picture: found && (await staffPicture(context, request, staff, eventPicture(site, found))),
    guestsHref: found && found.signup === "here" ? site.href("events.adminGuests", { id: found.id }) : null,
    back: { href: site.href("events.admin"), label: site.t("events.title") },
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, EVENTS_VOCABULARY, "events.admin.", "events.field.") },
  };
}

const STATUS_ACTIVITY: Record<EventStatus, string> = { published: "events.activity.published", draft: "events.activity.draft", cancelled: "events.activity.cancelled" };

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "events.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const { timezone, currency } = site.site;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const id = params.id === "new" ? null : (params.id ?? null);
  const before = id ? await getEvent(db, id) : null;
  if (id && !before) return { ok: false as const, field: null, message: site.t("events.problem.notFound") };
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "events", summary: site.t(key, { name }) });

  if (before && intent === "delete") {
    await deleteEvent(db, before.id);
    await log("events.activity.deleted", before.title);
    throw redirect(site.href("events.admin"));
  }
  if (before && intent === "copy") throw redirect(site.href("events.adminEvent", { id: await copyEvent(db, before, timezone) }));
  if (before && (intent === "draft" || intent === "cancelled" || (intent === "published" && !form.has("title")))) {
    await setEventStatus(db, before.id, intent);
    await log(STATUS_ACTIVITY[intent], before.title);
    return { ok: true as const };
  }

  const problem = id ? await editingProblem(tueely, form, editing("events.event", id)) : null;
  if (problem) return { ok: false as const, field: null, message: problem };
  const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, field: "photo", message: photoProblem(tueely, image.problem) };
  const priceText = formText(form, "price", 30);
  const price = priceText ? formMoney(form, "price", currency) : null;
  if (priceText && price === null) return { ok: false as const, field: "price", message: site.t("events.problem.price") };
  const signup = formText(form, "signup", 10) as Signup;
  const title = formText(form, "title", 120);
  const saved = await saveEvent(
    db,
    id,
    {
      title,
      summary: formText(form, "summary", 300),
      body: formText(form, "body", 50_000),
      imageUrl: image.url,
      imageAlt: formText(form, "imageAlt", 200),
      date: formText(form, "date", 10),
      starts: formText(form, "starts", 5),
      ends: formText(form, "ends", 5),
      place: formText(form, "place", 200),
      priceMinor: price,
      priceNote: formText(form, "priceNote", 80),
      signup: SIGNUPS.includes(signup) ? signup : "none",
      signupUrl: formText(form, "signupUrl", 500),
      capacity: formInteger(form, "capacity"),
      maxParty: formInteger(form, "maxParty") ?? 6,
    },
    timezone,
  );
  if (!saved.ok) return { ok: false as const, field: saved.problem, message: site.t(`events.problem.${saved.problem}`) };
  if (intent === "published") {
    await setEventStatus(db, saved.id, "published");
    await log("events.activity.published", title);
  } else await log(id ? "events.activity.saved" : "events.activity.added", title);
  if (!id) throw redirect(`${site.href("events.adminEvent", { id: saved.id })}?saved`);
  return { ok: true as const };
}

export default function AdminEvent() {
  const { id, lock, event, date, starts, ends, price, currency, statusLabel, address, picture, guestsHref, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const [signup, setSignup] = useState<Signup>(event.signup);
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  return (
    <AdminPage
      title={id ? event.title : w["events.admin.add"]}
      back={back}
      actions={
        <>
          {id ? <ActionButton fields={{ intent: "copy" }}>{w["events.admin.copy"]}</ActionButton> : null}
          {guestsHref ? (
            <Link to={guestsHref} className={buttonClass("secondary", "sm")}>
              <IconUsers className="size-4" />
              {w["events.admin.guests"]}
            </Link>
          ) : null}
          {address ? (
            <a href={address} className={buttonClass("secondary", "sm")}>
              <IconExternalLink className="size-4" />
              {w["events.admin.see"]}
            </a>
          ) : null}
          <PictureButton picture={picture} tone="secondary" size="sm" />
        </>
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <Form method="post" encType="multipart/form-data" id={FORM} key={id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <AdminSection>
            <div className="grid gap-5">
              <Field label={w["events.field.title"]} {...errorFor("title")}>
                {(ids) => <Input {...ids} name="title" defaultValue={event.title} required maxLength={120} className="h-13! text-lg! font-semibold" />}
              </Field>
              <Field label={w["events.field.summary"]}>{(ids) => <TextArea {...ids} name="summary" defaultValue={event.summary} maxLength={300} rows={2} />}</Field>
              <MarkdownEditor name="body" label={w["events.field.body"]} defaultValue={event.body} rows={14} />
              <div className="grid gap-5 sm:grid-cols-2">
                <PhotoField name="image" label={w["events.field.photo"]} current={event.imageUrl} {...errorFor("photo")} />
                <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                  {(ids) => <Input {...ids} name="imageAlt" defaultValue={event.imageAlt} maxLength={200} />}
                </Field>
              </div>
            </div>
          </AdminSection>
          <div className="grid gap-6">
            <AdminSection title={w["events.admin.details"]} {...(id ? { actions: <Badge tone={event.status === "published" ? "success" : event.status === "cancelled" ? "danger" : "neutral"}>{statusLabel}</Badge> } : {})}>
              <div className="grid grid-cols-2 gap-5">
                <Field label={w["events.field.date"]} className="col-span-2" {...errorFor("when")}>
                  {(ids) => <Input {...ids} name="date" type="date" defaultValue={date} required />}
                </Field>
                <Field label={w["events.field.starts"]}>{(ids) => <Input {...ids} name="starts" type="time" defaultValue={starts} required />}</Field>
                <Field label={w["events.field.ends"]}>{(ids) => <Input {...ids} name="ends" type="time" defaultValue={ends} />}</Field>
                <Field label={w["events.field.place"]} hint={w["events.field.placeHint"]} className="col-span-2">
                  {(ids) => <Input {...ids} name="place" defaultValue={event.place} maxLength={200} />}
                </Field>
                <Field label={`${w["events.field.price"]} (${currency})`} hint={w["events.field.priceHint"]} className="col-span-2" {...errorFor("price")}>
                  {(ids) => <Input {...ids} name="price" inputMode="decimal" defaultValue={price} maxLength={20} />}
                </Field>
                <Field label={w["events.field.priceNote"]} className="col-span-2">
                  {(ids) => <Input {...ids} name="priceNote" defaultValue={event.priceNote} maxLength={80} />}
                </Field>
              </div>
            </AdminSection>
            <AdminSection title={w["events.admin.signups"]}>
              <div className="grid grid-cols-2 gap-5">
                <Field label={w["events.field.signup"]} className="col-span-2">
                  {(ids) => (
                    <Select {...ids} name="signup" value={signup} onChange={(change) => setSignup(change.currentTarget.value as Signup)}>
                      {SIGNUPS.map((value) => (
                        <option key={value} value={value}>
                          {w[`events.field.signup.${value}`]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {signup === "link" ? (
                  <Field label={w["events.field.signupUrl"]} className="col-span-2" {...errorFor("url")}>
                    {(ids) => <Input {...ids} name="signupUrl" type="url" placeholder="https://" defaultValue={event.signupUrl ?? ""} maxLength={500} required />}
                  </Field>
                ) : null}
                {signup === "here" ? (
                  <>
                    <Field label={w["events.field.capacity"]} hint={w["events.field.capacityHint"]}>
                      {(ids) => <Input {...ids} name="capacity" type="number" inputMode="numeric" min={1} max={100_000} defaultValue={event.capacity ?? ""} />}
                    </Field>
                    <Field label={w["events.field.maxParty"]}>{(ids) => <Input {...ids} name="maxParty" type="number" inputMode="numeric" min={1} max={500} defaultValue={event.maxParty} required />}</Field>
                  </>
                ) : null}
              </div>
            </AdminSection>
          </div>
        </Form>
        {event.status === "draft" ? (
          <SaveBar form={FORM} name="intent" value="published" label={w["events.admin.publish"]}>
            <Button form={FORM} tone="secondary" name="intent" value="save">
              {word("core.admin.save")}
            </Button>
            {id ? <DeleteButton name={event.title} words={w} /> : null}
          </SaveBar>
        ) : (
          <SaveBar form={FORM}>
            {event.status === "published" ? (
              <>
                <ActionButton size="md" fields={{ intent: "draft" }}>
                  {w["events.admin.unpublish"]}
                </ActionButton>
                <ActionButton size="md" tone="ghost" className="text-danger" fields={{ intent: "cancelled" }} confirm={fillWords(w["events.admin.cancelConfirm"], { name: event.title })}>
                  {w["events.admin.cancel"]}
                </ActionButton>
              </>
            ) : (
              <ActionButton size="md" fields={{ intent: "published" }}>
                {w["events.admin.uncancel"]}
              </ActionButton>
            )}
            <DeleteButton name={event.title} words={w} />
          </SaveBar>
        )}
      </EditingLock>
    </AdminPage>
  );
}

function DeleteButton({ name, words: w }: { readonly name: string; readonly words: { readonly delete: string; readonly "events.admin.deleteConfirm": string } }) {
  return (
    <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["events.admin.deleteConfirm"], { name })}>
      {w.delete}
    </ActionButton>
  );
}

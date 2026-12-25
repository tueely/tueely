// Who's coming to an event: tick them off as they arrive, add someone who
// called, and take the list away as a spreadsheet.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, Field, IconCheck, IconDownload, Input } from "../../../ui/index.js";
import { EVENTS_VOCABULARY } from "../index.js";
import { eventCard, eventParty, getEvent, listGuests, setGuestStatus, signUp, type GuestStatus } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  await requireStaff(context, request, "events.guests");
  const { db, site } = getTueely(context);
  const event = await getEvent(db, params.id ?? "");
  if (!event) throw new Response(site.t("events.problem.notFound"), { status: 404 });
  const guests = await listGuests(db, event.id);
  const card = eventCard(site, event);
  const region = localeRegion(site.site.locale);
  const here = guests.filter((guest) => guest.status === "came").reduce((total, guest) => total + guest.party, 0);
  return {
    title: event.title,
    when: `${card.day}, ${card.time}`,
    total: site.t("events.guests.total", { count: event.coming, came: here }),
    share: event.capacity === null ? null : { text: site.t("events.admin.comingOf", { count: event.coming, capacity: event.capacity }), percent: Math.min(100, Math.round((event.coming / event.capacity) * 100)) },
    guests: guests.map((guest) => ({
      id: guest.id,
      name: guest.name,
      party: eventParty(site, guest.party),
      notes: guest.notes,
      status: guest.status,
      statusLabel: site.t(`events.guests.status.${guest.status}`),
      email: guest.email,
      phone: guest.phone ? { text: formatPhone(guest.phone, region), href: phoneHref(guest.phone) } : null,
    })),
    exportHref: guests.length > 0 ? site.href("events.adminExport", { id: event.id }) : null,
    back: { href: site.href("events.admin"), label: site.t("events.title") },
    words: { name: site.t("events.signup.name"), email: site.t("events.signup.email"), phone: site.t("events.signup.phone"), party: site.t("events.signup.party"), ...wordsUnder(site.t, EVENTS_VOCABULARY, "events.guests.") },
  };
}

const STATUSES: readonly GuestStatus[] = ["going", "came", "cancelled"];

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "events.guests");
  const { db, site } = getTueely(context);
  const event = await getEvent(db, params.id ?? "");
  if (!event) return { ok: false as const, message: site.t("events.problem.notFound") };
  const form = await request.formData();
  const status = formText(form, "status", 10) as GuestStatus;
  if (STATUSES.includes(status)) {
    const done = await setGuestStatus(db, event.id, formText(form, "id", 40), status);
    return done ? { ok: true as const } : { ok: false as const, message: site.t("events.problem.full") };
  }
  const result = await signUp(db, site, event, { name: formText(form, "name", 80), email: formText(form, "email", 120), phone: formText(form, "phone", 30), party: formText(form, "party", 4), notes: "" }, { byStaff: true });
  if (!result.ok) return { ok: false as const, message: site.t(`events.problem.${result.problem}`, { max: event.maxParty }) };
  await logActivity(db, { actor: staff.name, module: "events", summary: site.t("events.activity.guest", { guest: result.name, name: event.title }) });
  return { ok: true as const };
}

export default function AdminGuests() {
  const { title, when, total, share, guests, exportHref, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <AdminPage
      title={title}
      description={when}
      back={back}
      actions={
        exportHref ? (
          <a href={exportHref} className={buttonClass("secondary")}>
            <IconDownload className="size-4" />
            {w["events.guests.download"]}
          </a>
        ) : undefined
      }
    >
      <ActionNotice result={result && !result.ok ? result : null} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <AdminSection flush title={w["events.guests.title"]} description={total}>
          {guests.length === 0 ? <EmptyState>{w["events.guests.none"]}</EmptyState> : null}
          <ul>
            {guests.map((guest) => (
              <li key={guest.id} className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border px-5 py-4 last:border-0 sm:px-6 ${guest.status === "cancelled" ? "opacity-60" : ""}`}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-bold">{guest.name}</span>
                    <span>{guest.party}</span>
                    {guest.status === "going" ? null : <Badge tone={guest.status === "came" ? "success" : "neutral"}>{guest.statusLabel}</Badge>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground pointer-coarse:gap-y-3.5">
                    {guest.phone ? (
                      <a href={guest.phone.href} className="tap-box underline-offset-4 hover:underline">
                        {guest.phone.text}
                      </a>
                    ) : null}
                    {guest.email ? (
                      <a href={`mailto:${guest.email}`} className="tap-box break-all underline-offset-4 hover:underline">
                        {guest.email}
                      </a>
                    ) : null}
                  </p>
                  {guest.notes ? <p className="mt-1.5 text-sm">{guest.notes}</p> : null}
                </div>
                <div className="flex gap-2">
                  {guest.status === "going" ? (
                    <>
                      <ActionButton tone="primary" fields={{ id: guest.id, status: "came" }}>
                        <IconCheck className="size-4" />
                        {w["events.guests.came"]}
                      </ActionButton>
                      <ActionButton tone="ghost" fields={{ id: guest.id, status: "cancelled" }}>
                        {w["events.guests.cancel"]}
                      </ActionButton>
                    </>
                  ) : (
                    <ActionButton fields={{ id: guest.id, status: "going" }}>{w["events.guests.undo"]}</ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </AdminSection>
        <div className="grid gap-6">
          {share ? (
            <AdminSection>
              <p className="font-bold">{share.text}</p>
              <span aria-hidden="true" className="mt-3 block h-2 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-chart" style={{ width: `${share.percent}%` }} />
              </span>
            </AdminSection>
          ) : null}
          <AdminSection title={w["events.guests.add"]}>
            <Form key={guests.length} method="post" className="grid gap-4">
              <Field label={w["events.guests.name"]}>{(ids) => <Input {...ids} name="name" maxLength={80} required />}</Field>
              <Field label={w.party}>{(ids) => <Input {...ids} name="party" type="number" inputMode="numeric" min={1} max={999} defaultValue={1} required />}</Field>
              <Field label={w.phone}>{(ids) => <Input {...ids} name="phone" type="tel" maxLength={30} />}</Field>
              <Field label={w.email}>{(ids) => <Input {...ids} name="email" type="email" maxLength={120} />}</Field>
              <Button tone="secondary" disabled={busy}>
                {w["events.guests.add"]}
              </Button>
            </Form>
          </AdminSection>
        </div>
      </div>
    </AdminPage>
  );
}

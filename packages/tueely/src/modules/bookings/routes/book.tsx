// The booking page: a guest asks for a day, a time and a table for so many.
// Staff answer in the admin; nothing is confirmed automatically.
import { useState } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { phoneHref } from "../../../core/index.js";
import { clientIp, formText, getPageMeta, getSiteHours, getTueely, isBot, overLimit } from "../../../server/index.js";
import { BotTrap, Button, Field, Input, Notice, Select, TextArea } from "../../../ui/index.js";
import { bookingCalendar, bookingSettings, bookingWhen, createBooking, partyText } from "../server.js";

const WORDS = [
  "bookings.title",
  "bookings.intro",
  "bookings.name",
  "bookings.phone",
  "bookings.phoneHint",
  "bookings.email",
  "bookings.party",
  "bookings.date",
  "bookings.time",
  "bookings.chooseTime",
  "bookings.notes",
  "bookings.notesHint",
  "bookings.send",
  "bookings.sending",
  "bookings.sentAgain",
  "bookings.closed",
  "bookings.noHours",
] as const;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { site } = tueely;
  const [settings, hours] = await Promise.all([bookingSettings(tueely), getSiteHours(tueely)]);
  const calendar = settings.open && hours.week ? bookingCalendar(site, hours.week, hours.special, settings, Date.now()) : null;
  const phone = site.site.contact?.phone ?? null;
  return {
    meta: getPageMeta(context, request, { title: site.t("bookings.title") }),
    words: Object.fromEntries(WORDS.map((key) => [key.slice("bookings.".length), site.t(key)])) as Record<string, string>,
    href: site.href("bookings.index"),
    open: settings.open,
    note: settings.note,
    maxParty: settings.maxParty,
    calendar,
    callUs: phone ? { text: site.t("bookings.callUs", { phone }), href: phoneHref(phone) } : null,
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request }: ActionFunctionArgs) {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const form = await request.formData();
  // A bot filled in the field people can't see: say thanks and keep nothing.
  if (isBot(form)) return { ok: true as const, message: site.t("bookings.thanks") };
  if (await overLimit(db, { bucket: "bookings.request", key: clientIp(request), limit: 6, windowMinutes: 30 })) {
    return { ok: false as const, message: site.t("bookings.problem.tooMany"), field: null };
  }
  const result = await createBooking(tueely, {
    name: formText(form, "name", 80),
    phone: formText(form, "phone", 30),
    email: formText(form, "email", 120),
    party: formText(form, "party", 4),
    date: formText(form, "date", 10),
    time: formText(form, "time", 4),
    notes: formText(form, "notes", 500),
  });
  if (!result.ok) return { ok: false as const, message: site.t(result.problem.key, result.problem.values), field: result.field ?? null };
  const { booking } = result;
  return {
    ok: true as const,
    message: site.t("bookings.sent", { name: booking.name, party: partyText(site, booking.partySize), when: bookingWhen(site, booking) }),
  };
}

export default function BookingPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const { words: w, calendar } = data;
  const [date, setDate] = useState(calendar?.days[0]?.date ?? "");
  const day = calendar?.days.find((entry) => entry.date === date) ?? calendar?.days[0];
  const times = day && calendar ? (calendar.times[day.times] ?? []) : [];
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);
  const sending = navigation.state === "submitting";

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight text-foreground">{w.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{w.intro}</p>
      {data.note ? <p className="mt-4 whitespace-pre-line rounded-card border border-border bg-card p-4 text-sm text-foreground">{data.note}</p> : null}

      {result?.ok ? (
        <div className="mt-8 flex flex-col items-start gap-4">
          <Notice tone="success">{result.message}</Notice>
          <Link to={data.href} className="text-sm text-primary underline-offset-4 hover:underline">
            {w.sentAgain}
          </Link>
        </div>
      ) : !data.open || !calendar || calendar.days.length === 0 ? (
        <div className="mt-8 flex flex-col gap-3">
          <Notice tone="info">{data.open ? w.noHours : w.closed}</Notice>
          {data.callUs ? (
            <a href={data.callUs.href} className="text-primary underline-offset-4 hover:underline">
              {data.callUs.text}
            </a>
          ) : null}
        </div>
      ) : (
        <Form method="post" className="relative mt-8 grid gap-5 sm:grid-cols-2">
          <BotTrap />
          {result && !result.ok && !result.field ? (
            <Notice tone="danger" className="sm:col-span-2">
              {result.message}
            </Notice>
          ) : null}
          <Field label={w.date!} error={error("date")}>
            {(props) => (
              <Select {...props} name="date" value={day?.date ?? ""} onChange={(event) => setDate(event.currentTarget.value)} required>
                {calendar.days.map((entry) => (
                  <option key={entry.date} value={entry.date}>
                    {entry.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={w.time!} error={error("time")}>
            {(props) => (
              <Select {...props} key={day?.date} name="time" defaultValue="" required>
                <option value="" disabled>
                  {w.chooseTime}
                </option>
                {times.map((time) => (
                  <option key={time.value} value={time.value}>
                    {time.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={w.party!} error={error("party")}>
            {(props) => <Input {...props} name="party" type="number" inputMode="numeric" min={1} max={data.maxParty} defaultValue={2} required />}
          </Field>
          <Field label={w.name!} error={error("name")}>
            {(props) => <Input {...props} name="name" autoComplete="name" maxLength={80} required />}
          </Field>
          <Field label={w.phone!} hint={w.phoneHint} error={error("phone")}>
            {(props) => <Input {...props} name="phone" type="tel" autoComplete="tel" maxLength={30} required />}
          </Field>
          <Field label={w.email!} error={error("email")}>
            {(props) => <Input {...props} name="email" type="email" autoComplete="email" maxLength={120} />}
          </Field>
          <Field label={w.notes!} hint={w.notesHint} className="sm:col-span-2">
            {(props) => <TextArea {...props} name="notes" rows={3} maxLength={500} />}
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" size="lg" disabled={sending}>
              {sending ? w.sending : w.send}
            </Button>
          </div>
        </Form>
      )}
    </main>
  );
}

// The booking page: a guest asks for a day, a time and a table for so many,
// or for one of the services. Staff answer in the admin: nothing is
// confirmed until they do.
import { useRef, useState } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { fillWords, wordsFor } from "../../../admin/index.js";
import { localeRegion, phoneHref } from "../../../core/index.js";
import { clientIp, formText, getPageMeta, getSiteData, getSiteHours, getTueely, isBot, overLimit } from "../../../server/index.js";
import { BotTrap, Button, buttonClass, Choice, ChoiceGroup, Field, glide, HoursTable, IconArrowLeft, IconArrowRight, IconButton, IconPhone, Input, Notice, PageHeader, PAGE_TOP, Select, TextArea, useAnswer } from "../../../ui/index.js";
import { listServices, serviceFacts } from "../../services/server.js";
import { mailAboutRequest } from "../mail.js";
import { bookingCalendar, bookingSettings, bookingWhen, createBooking, partyText, type BookingCalendar } from "../server.js";

const WORDS = [
  "bookings.service",
  "bookings.serviceAny",
  "bookings.who",
  "bookings.name",
  "bookings.phone",
  "bookings.phoneHint",
  "bookings.email",
  "bookings.party",
  "bookings.partyMore",
  "bookings.partyOne",
  "bookings.partyMany",
  "bookings.date",
  "bookings.time",
  "bookings.morning",
  "bookings.afternoon",
  "bookings.evening",
  "bookings.earlier",
  "bookings.later",
  "bookings.summary",
  "bookings.summaryAt",
  "bookings.notes",
  "bookings.notesHint",
  "bookings.send",
  "bookings.sending",
  "bookings.sentTitle",
  "bookings.sentAgain",
  "bookings.closed",
  "bookings.noHours",
] as const;

/** Party sizes that get a button of their own. Bigger ones type a number. */
const PARTY_BUTTONS = 8;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const [settings, siteHours, { hours }, services] = await Promise.all([
    bookingSettings(tueely),
    getSiteHours(tueely),
    getSiteData(context, request),
    site.has("services") ? listServices(db, { bookable: true }) : [],
  ]);
  const calendar = settings.open && siteHours.week ? bookingCalendar(site, siteHours.week, siteHours.special, settings, Date.now()) : null;
  const phone = site.site.contact?.phone ?? null;
  const asked = new URL(request.url).searchParams.get("service");
  return {
    meta: getPageMeta(context, request, { title: site.t("bookings.title"), description: site.t("bookings.intro") }),
    title: site.t("bookings.title"),
    intro: site.t("bookings.intro"),
    words: wordsFor(site.t, WORDS),
    href: site.href("bookings.index"),
    open: settings.open,
    note: settings.note,
    maxParty: settings.maxParty,
    askParty: settings.askParty,
    calendar,
    hours,
    services: services.map((service) => ({ name: service.name, facts: serviceFacts(site, service).join(", "), chosen: service.slug === asked })),
    callUs: phone ? { text: site.t("bookings.callUs", { phone }), href: phoneHref(phone, localeRegion(site.site.locale)) } : null,
  };
}

export const handle = PAGE_TOP;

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
  const party = formText(form, "party", 4);
  // Only a service on the list, by its name: this is kept with the booking.
  const asked = formText(form, "service", 120);
  const service = asked && site.has("services") ? (await listServices(db, { bookable: true })).find((entry) => entry.name === asked) : undefined;
  const result = await createBooking(tueely, {
    name: formText(form, "name", 80),
    phone: formText(form, "phone", 30),
    email: formText(form, "email", 120),
    party: party === "more" ? formText(form, "partyMore", 4) : party,
    date: formText(form, "date", 10),
    time: formText(form, "time", 4),
    notes: formText(form, "notes", 500),
    ...(service ? { service: service.name } : {}),
  });
  if (!result.ok) return { ok: false as const, message: site.t(result.problem.key, result.problem.values), field: result.field ?? null };
  const { booking } = result;
  mailAboutRequest(tueely, booking);
  return {
    ok: true as const,
    message: site.t("bookings.sent", {
      name: booking.name,
      party: booking.service ?? partyText(site, booking.partySize),
      when: bookingWhen(site, booking),
    }),
  };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function BookingPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const answer = useAnswer(result);
  const { words: w, calendar } = data;
  return (
    <main className="pb-20 lg:pb-28">
      <PageHeader title={data.title} intro={data.intro} />
      <div className="site-width grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_21rem] xl:gap-x-24">
        {result?.ok ? (
          <section ref={answer} tabIndex={-1} className="tone-brand rounded-card p-7 outline-none sm:p-12">
            <h2 className="display-lg">{w["bookings.sentTitle"]}</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed sm:text-xl">{result.message}</p>
            <Link to={data.href} className={`${buttonClass("outline")} mt-8`}>
              {w["bookings.sentAgain"]}
            </Link>
          </section>
        ) : !data.open || !calendar || calendar.days.length === 0 ? (
          <div className="grid max-w-2xl justify-items-start gap-5">
            <Notice tone="info">{data.open ? w["bookings.noHours"] : w["bookings.closed"]}</Notice>
            {data.callUs ? (
              <a href={data.callUs.href} className={buttonClass("primary", "lg")}>
                <IconPhone className="size-5" />
                {data.callUs.text}
              </a>
            ) : null}
          </div>
        ) : (
          <BookingForm data={data} calendar={calendar} problem={result ?? null} answer={answer} />
        )}
        <aside className="grid gap-8 lg:sticky lg:top-clear">
          {data.note ? <p className="whitespace-pre-line rounded-card bg-primary-soft p-6 text-[0.9375rem] leading-relaxed">{data.note}</p> : null}
          {data.hours ? (
            <section aria-label={data.hours.title}>
              <h2 className="display-xs mb-2">{data.hours.title}</h2>
              <HoursTable hours={data.hours} className="max-w-none!" />
            </section>
          ) : null}
          {data.callUs && calendar ? (
            <a href={data.callUs.href} className="tap-box inline-flex items-center gap-2.5 font-semibold underline-offset-4 hover:underline">
              <IconPhone className="size-5 opacity-60" />
              {data.callUs.text}
            </a>
          ) : null}
        </aside>
      </div>
    </main>
  );
}

interface BookingFormProps {
  readonly data: Data;
  readonly calendar: BookingCalendar;
  readonly problem: { readonly message: string; readonly field?: string | null } | null;
  readonly answer: (element: HTMLElement | null) => void;
}

function BookingForm({ data, calendar, problem, answer }: BookingFormProps) {
  const { words: w } = data;
  const sending = useNavigation().state === "submitting";
  const [party, setParty] = useState("2");
  const [exact, setExact] = useState("");
  const [date, setDate] = useState(calendar.days[0]?.date ?? "");
  const [time, setTime] = useState("");

  const day = calendar.days.find((entry) => entry.date === date) ?? calendar.days[0]!;
  const times = calendar.times[day.times] ?? [];
  const parts = [
    { label: w["bookings.morning"], times: times.filter((entry) => entry.value < 12 * 60) },
    { label: w["bookings.afternoon"], times: times.filter((entry) => entry.value >= 12 * 60 && entry.value < 17 * 60) },
    { label: w["bookings.evening"], times: times.filter((entry) => entry.value >= 17 * 60) },
  ].filter((part) => part.times.length > 0);
  const chosen = times.find((entry) => String(entry.value) === time);
  const error = (field: string) => (problem?.field === field ? problem.message : undefined);

  const count = party === "more" ? Number(exact) : Number(party);
  const people = count === 1 ? w["bookings.partyOne"] : count > 1 ? fillWords(w["bookings.partyMany"], { count }) : null;
  const when = chosen ? fillWords(w["bookings.summaryAt"], { day: day.label, time: chosen.label }) : null;
  const summary = when ? (data.askParty && people ? fillWords(w["bookings.summary"], { party: people, when }) : when) : null;

  return (
    <Form ref={answer} method="post" className="relative grid min-w-0 gap-10">
      <BotTrap />
      {problem && !problem.field ? <Notice tone="danger">{problem.message}</Notice> : null}

      {data.services.length > 0 ? (
        <Field label={<span className="text-lg font-bold">{w["bookings.service"]}</span>} className="max-w-xl">
          {(props) => (
            <Select {...props} name="service" defaultValue={data.services.find((service) => service.chosen)?.name ?? ""} className="h-13!">
              <option value="">{w["bookings.serviceAny"]}</option>
              {data.services.map((service) => (
                <option key={service.name} value={service.name}>
                  {service.facts ? `${service.name} (${service.facts})` : service.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}

      {data.askParty ? (
        <ChoiceGroup legend={w["bookings.party"]} error={error("party")}>
          <div className="flex flex-wrap items-center gap-2">
            {Array.from({ length: Math.min(PARTY_BUTTONS, data.maxParty) }, (_, index) => String(index + 1)).map((size) => (
              <Choice key={size} name="party" value={size} checked={party === size} onChange={() => setParty(size)} className="min-w-12 px-0!">
                {size}
              </Choice>
            ))}
            {data.maxParty > PARTY_BUTTONS ? (
              <>
                <Choice name="party" value="more" checked={party === "more"} onChange={() => setParty("more")} className="min-w-14">
                  {PARTY_BUTTONS + 1}+
                </Choice>
                {party === "more" ? (
                  <Input
                    name="partyMore"
                    type="number"
                    inputMode="numeric"
                    aria-label={w["bookings.partyMore"]}
                    placeholder={w["bookings.partyMore"]}
                    min={PARTY_BUTTONS + 1}
                    max={data.maxParty}
                    value={exact}
                    onChange={(event) => setExact(event.currentTarget.value)}
                    autoFocus
                    required
                    className="w-52!"
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </ChoiceGroup>
      ) : null}

      <ChoiceGroup legend={w["bookings.date"]} error={error("date")}>
        <DayStrip days={calendar.days} value={day.date} onChange={setDate} earlier={w["bookings.earlier"]} later={w["bookings.later"]} />
      </ChoiceGroup>

      <ChoiceGroup legend={w["bookings.time"]} error={error("time")}>
        <div className="grid gap-5">
          {parts.map((part) => (
            <div key={part.label}>
              {parts.length > 1 ? <p className="mb-2 text-sm font-semibold text-muted-foreground">{part.label}</p> : null}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
                {part.times.map((entry) => (
                  <Choice key={entry.value} name="time" value={entry.value} checked={time === String(entry.value)} onChange={() => setTime(String(entry.value))} required className="type-figures px-1!">
                    {entry.label}
                  </Choice>
                ))}
              </div>
            </div>
          ))}
        </div>
      </ChoiceGroup>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-bold">{w["bookings.who"]}</legend>
        <Field label={w["bookings.name"]} error={error("name")} className="sm:col-span-2">
          {(props) => <Input {...props} name="name" autoComplete="name" maxLength={80} required />}
        </Field>
        <Field label={w["bookings.phone"]} hint={w["bookings.phoneHint"]} error={error("phone")}>
          {(props) => <Input {...props} name="phone" type="tel" autoComplete="tel" maxLength={30} required />}
        </Field>
        <Field label={w["bookings.email"]} error={error("email")}>
          {(props) => <Input {...props} name="email" type="email" autoComplete="email" maxLength={120} />}
        </Field>
        <Field label={w["bookings.notes"]} hint={w["bookings.notesHint"]} className="sm:col-span-2">
          {(props) => <TextArea {...props} name="notes" rows={3} maxLength={500} />}
        </Field>
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t-2 border-foreground pt-6">
        <Button type="submit" size="lg" disabled={sending}>
          {sending ? w["bookings.sending"] : w["bookings.send"]}
        </Button>
        {/* What's being asked for, said once more beside the button. */}
        <p aria-live="polite" className="text-lg font-semibold">
          {summary}
        </p>
      </div>
    </Form>
  );
}

/** The days with times left, as tiles in a strip that scrolls sideways. */
function DayStrip({ days, value, onChange, earlier, later }: { days: BookingCalendar["days"]; value: string; onChange: (date: string) => void; earlier: string; later: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const move = (by: number) => strip.current?.scrollBy({ left: by * strip.current.clientWidth * 0.85, behavior: glide() });
  return (
    <div>
      <div ref={strip} className="-mx-1 flex snap-x scroll-px-1 gap-2 overflow-x-auto p-1 [scrollbar-width:none]">
        {days.map((day) => (
          <Choice key={day.date} name="date" value={day.date} label={day.label} checked={day.date === value} onChange={() => onChange(day.date)} className="w-[4.5rem] shrink-0 snap-start flex-col gap-1 px-1! py-3">
            <span className="text-[0.8125rem] leading-none">{day.weekday}</span>
            <span className="type-number text-[1.75rem] leading-none">{day.day}</span>
            <span className="text-[0.8125rem] font-normal leading-none">{day.month}</span>
          </Choice>
        ))}
      </div>
      <div className="mt-2 hidden gap-1 sm:flex">
        <IconButton tone="ghost" aria-label={earlier} onClick={() => move(-1)}>
          <IconArrowLeft className="size-5" />
        </IconButton>
        <IconButton tone="ghost" aria-label={later} onClick={() => move(1)}>
          <IconArrowRight className="size-5" />
        </IconButton>
      </div>
    </div>
  );
}

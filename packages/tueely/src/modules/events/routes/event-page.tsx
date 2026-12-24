// One event: when, where, what happens, and saving a place.
import type { ReactNode } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { wordsUnder } from "../../../admin/index.js";
import { formatAddress, mapSearchUrl, siteOrigin, withoutLinks } from "../../../core/index.js";
import { clientIp, formText, getPageMeta, getTueely, isBot, overLimit } from "../../../server/index.js";
import { BackLink, Badge, BotTrap, Button, buttonClass, Field, IconCalendarDays, IconExternalLink, Input, JsonLd, Markdown, Notice, Photo, Select, TextArea, useAnswer } from "../../../ui/index.js";
import { EVENTS_VOCABULARY } from "../index.js";
import { eventCard, eventParty, eventPlace, eventStructuredData, getEventPage, isOver, placesLeft, signUp } from "../server.js";

/** Party sizes offered as a list. Past this many, people type a number. */
const LISTED = 12;

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const { db, site } = getTueely(context);
  const event = await getEventPage(db, params.event ?? "");
  if (!event) throw new Response(site.t("events.notFound"), { status: 404 });
  const card = eventCard(site, event);
  const address = site.site.contact?.address;
  const left = placesLeft(event);
  const state = event.status === "cancelled" ? ("cancelled" as const) : isOver(event) ? ("over" as const) : event.signup === "here" ? (left === 0 ? ("full" as const) : ("open" as const)) : event.signup;
  return {
    meta: getPageMeta(context, request, {
      title: event.title,
      ...(event.summary ? { description: event.summary } : {}),
      ...(event.imageUrl ? { image: event.imageUrl } : {}),
    }),
    structuredData: eventStructuredData(site, siteOrigin(site, request.url), event),
    card,
    body: withoutLinks(event.body, site.isOff),
    state,
    where: { text: eventPlace(site, event), detail: !event.place && address ? formatAddress(address) : null, href: event.place ? mapSearchUrl(event.place) : (site.site.contact?.mapUrl ?? (address ? mapSearchUrl(address) : null)) },
    calendarHref: site.href("events.calendar", { event: event.slug }),
    ticketsHref: event.signupUrl,
    pays: event.priceMinor !== null,
    most: Math.min(event.maxParty, left ?? event.maxParty),
    parties: Array.from({ length: Math.min(LISTED, event.maxParty, left ?? event.maxParty) }, (_, index) => ({ value: index + 1, label: eventParty(site, index + 1) })),
    back: { href: site.href("events.index"), label: site.t("events.back") },
    words: wordsUnder(site.t, EVENTS_VOCABULARY, "events."),
  };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export async function action({ context, request, params }: ActionFunctionArgs) {
  const { db, site } = getTueely(context);
  const event = await getEventPage(db, params.event ?? "");
  if (!event) throw new Response(site.t("events.notFound"), { status: 404 });
  const form = await request.formData();
  if (isBot(form)) return { ok: true as const, message: site.t("events.signup.thanks") };
  if (await overLimit(db, { bucket: "events.signup", key: clientIp(request), limit: 8, windowMinutes: 30 })) return { ok: false as const, field: null, message: site.t("events.problem.tooMany") };
  const result = await signUp(db, site, event, {
    name: formText(form, "name", 80),
    email: formText(form, "email", 120),
    phone: formText(form, "phone", 30),
    party: formText(form, "party", 4),
    notes: formText(form, "notes", 500),
  });
  if (!result.ok) return { ok: false as const, field: result.field, message: site.t(`events.problem.${result.problem}`, { max: event.maxParty }) };
  const { day, time } = eventCard(site, event);
  return { ok: true as const, message: site.t("events.signup.done", { name: result.name, party: eventParty(site, result.party), when: `${day}, ${time}` }) };
}

export default function EventPage() {
  const data = useLoaderData<typeof loader>();
  const { card, words: w, where } = data;
  return (
    <main className="site-width pb-20 pt-8 lg:pb-28 lg:pt-12">
      <JsonLd data={data.structuredData} />
      <BackLink {...data.back} />
      <article className="mt-6">
        <header className="max-w-5xl">
          {card.note ? (
            <Badge tone={card.isOff ? "danger" : "accent"} className="mb-4 px-2.5! py-1! text-sm!">
              {card.note}
            </Badge>
          ) : null}
          <h1 className="display-xl">{card.title}</h1>
          {card.summary ? <p className="mt-5 max-w-2xl text-xl leading-relaxed text-muted-foreground">{card.summary}</p> : null}
        </header>
        {card.photo ? <Photo priority src={card.photo.src} alt={card.photo.alt} className="mt-9 aspect-[4/3] rounded-photo sm:aspect-[2/1] lg:mt-12 lg:aspect-[21/9]" /> : null}
        <div className="mt-10 grid items-start gap-x-16 gap-y-12 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_25rem]">
          <div className="grid gap-10">
            <dl className="grid gap-x-10 gap-y-6 border-y-2 border-foreground py-6 sm:grid-cols-3">
              <Fact label={w["events.when"]}>
                <time dateTime={card.startsAt}>{card.day}</time>
                <span className="type-figures block font-normal text-muted-foreground">{card.time}</span>
              </Fact>
              <Fact label={w["events.where"]}>
                {where.href ? (
                  <a href={where.href} target="_blank" rel="noopener noreferrer" className="tap-box underline-offset-4 hover:underline">
                    {where.text}
                  </a>
                ) : (
                  where.text
                )}
                {where.detail ? <span className="block font-normal text-muted-foreground">{where.detail}</span> : null}
              </Fact>
              <Fact label={w["events.price"]}>{card.price}</Fact>
            </dl>
            {data.body ? <Markdown text={data.body} className="max-w-2xl" /> : null}
          </div>
          <aside className="rounded-card bg-primary-soft p-6 sm:p-8 lg:sticky lg:top-clear">
            <SignUp data={data} />
          </aside>
        </div>
      </article>
    </main>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-bold leading-snug">{children}</dd>
    </div>
  );
}

/** Saving a place, or why there's no need to, or no way to. */
function SignUp({ data }: { data: Awaited<ReturnType<typeof loader>> }) {
  const { words: w, state } = data;
  const result = useActionData<typeof action>();
  const answer = useAnswer(result);
  const sending = useNavigation().state === "submitting";
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);
  const calendar = (
    <a href={data.calendarHref} className={`${buttonClass("outline")} w-full`}>
      <IconCalendarDays className="size-4.5" />
      {w["events.addToCalendar"]}
    </a>
  );
  if (result?.ok) {
    return (
      <div ref={answer} tabIndex={-1} className="grid gap-4 outline-none">
        <h2 className="display-md">{w["events.signup.doneTitle"]}</h2>
        <p className="text-lg leading-relaxed">{result.message}</p>
        {calendar}
        <p className="text-sm leading-relaxed opacity-80">{w["events.signup.change"]}</p>
      </div>
    );
  }
  if (state === "cancelled") return <p className="text-lg font-semibold leading-relaxed">{w["events.cancelledText"]}</p>;
  if (state === "over") return <p className="text-lg font-semibold leading-relaxed">{w["events.over"]}</p>;
  if (state === "link" && data.ticketsHref) {
    return (
      <div className="grid gap-3">
        <a href={data.ticketsHref} target="_blank" rel="noopener noreferrer" className={buttonClass("ink", "lg")}>
          {w["events.tickets"]}
          <IconExternalLink className="size-4.5" />
        </a>
        {calendar}
      </div>
    );
  }
  if (state !== "open") {
    return (
      <div className="grid gap-5">
        <p className="text-lg font-semibold leading-relaxed">{state === "full" ? w["events.signup.fullText"] : w["events.justCome"]}</p>
        {state === "full" ? null : calendar}
      </div>
    );
  }
  return (
    <Form ref={answer} method="post" className="relative grid gap-4">
      <BotTrap />
      <h2 className="display-md mb-1">{w["events.signup.title"]}</h2>
      {result && !result.ok && !result.field ? <Notice tone="danger">{result.message}</Notice> : null}
      <Field label={w["events.signup.name"]} error={error("name")}>
        {(ids) => <Input {...ids} name="name" autoComplete="name" maxLength={80} required />}
      </Field>
      <Field label={w["events.signup.email"]} error={error("email")}>
        {(ids) => <Input {...ids} name="email" type="email" autoComplete="email" maxLength={120} required />}
      </Field>
      <Field label={w["events.signup.phone"]} error={error("phone")}>
        {(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" maxLength={30} />}
      </Field>
      <Field label={w["events.signup.party"]} error={error("party")}>
        {(ids) =>
          data.most > LISTED ? (
            <Input {...ids} name="party" type="number" inputMode="numeric" min={1} max={data.most} defaultValue={1} required />
          ) : (
            <Select {...ids} name="party" defaultValue="1">
              {data.parties.map((party) => (
                <option key={party.value} value={party.value}>
                  {party.label}
                </option>
              ))}
            </Select>
          )
        }
      </Field>
      <Field label={w["events.signup.notes"]}>{(ids) => <TextArea {...ids} name="notes" rows={2} maxLength={500} />}</Field>
      <Button tone="ink" size="lg" disabled={sending} className="mt-1">
        {sending ? w["events.signup.sending"] : w["events.signup.send"]}
      </Button>
      {data.pays ? <p className="text-center text-sm opacity-80">{w["events.signup.payThere"]}</p> : null}
    </Form>
  );
}

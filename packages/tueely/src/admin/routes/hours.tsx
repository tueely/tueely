// Opening hours: the usual week, and dates that differ from it.
import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import {
  addDays,
  formatDate,
  formatTime,
  isLocalDate,
  localDate,
  parseDayHours,
  parseOpeningHours,
  weekdayName,
  WEEKDAYS,
  type OpeningHours,
} from "../../core/index.js";
import { formText, getSiteHours, getTueely, logActivity, requireStaff, weekAsText, type StoredSpecialDay } from "../../server/index.js";
import { Button, Field, IconCopy, Input } from "../../ui/index.js";
import { HoursField, readDayTimes } from "../hours-field.js";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.hours");
  const tueely = getTueely(context);
  const { site } = tueely;
  const { locale, timezone } = site.site;
  const hours = await getSiteHours(tueely);
  const today = localDate(new Date(), timezone);
  const stored = await upcoming(tueely, today);
  return {
    today,
    fromConfig: hours.fromConfig,
    hasConfigHours: site.openingHours !== null,
    week: WEEKDAYS.map((day) => ({ day, name: weekdayName(day, locale), hours: weekAsText(hours.week)[day] ?? "closed" })),
    special: stored.map((entry) => ({ ...entry, name: formatDate(entry.date, locale), shown: dayText(entry.hours, locale, site.t("core.closed")) })),
    words: {
      title: site.t("core.admin.hours"),
      about: site.t("core.admin.hoursAbout"),
      week: site.t("core.hours.week"),
      weekHint: site.t("core.hours.weekHint"),
      fromConfig: site.t("core.hours.fromConfig"),
      special: site.t("core.hours.special"),
      specialHint: site.t("core.hours.specialHint"),
      date: site.t("core.hours.date"),
      note: site.t("core.hours.note"),
      notePlaceholder: site.t("core.hours.notePlaceholder"),
      copy: site.t("core.hours.copy"),
      save: site.t("core.admin.save"),
      add: site.t("core.admin.add"),
      remove: site.t("core.admin.remove"),
      saved: site.t("core.admin.saved"),
      none: site.t("core.hours.noChanges"),
    },
    times: {
      open: site.t("core.hours.open"),
      closed: site.t("core.closed"),
      from: site.t("core.hours.from"),
      to: site.t("core.hours.to"),
      addTime: site.t("core.hours.addTime"),
      removeTime: site.t("core.hours.removeTime"),
    },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.hours");
  const tueely = getTueely(context);
  const { site, settings, db } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const today = localDate(new Date(), site.site.timezone);
  const log = (summary: string) => logActivity(db, { actor: staff.name, module: "core", summary });

  if (intent === "week") {
    const week: Record<string, string> = {};
    for (const day of WEEKDAYS) week[day] = formText(form, day, 100) || "closed";
    try {
      parseOpeningHours(week as OpeningHours);
    } catch (error) {
      return { ok: false as const, message: (error as Error).message };
    }
    await settings.set("core.hours", week);
    await log(site.t("core.activity.hours"));
    return { ok: true as const };
  }
  if (intent === "reset") {
    await settings.set("core.hours", null);
    await log(site.t("core.activity.hoursReset"));
    return { ok: true as const };
  }
  if (intent === "special" || intent === "removeSpecial") {
    const date = formText(form, "date", 10);
    if (!isLocalDate(date) || date < today) return { ok: false as const, message: site.t("core.setting.invalid") };
    let list = (await upcoming(tueely, today)).filter((entry) => entry.date !== date);
    if (intent === "special") {
      const text = formText(form, "hours", 100) || "closed";
      try {
        parseDayHours(text, date);
      } catch (error) {
        return { ok: false as const, message: (error as Error).message };
      }
      list = byDate([...list, { date, hours: text, note: formText(form, "note", 80) }]).slice(0, 100);
      await settings.set("core.specialHours", list);
      await log(site.t("core.activity.special", { date, hours: text }));
    } else {
      await settings.set("core.specialHours", list);
      await log(site.t("core.activity.specialRemoved", { date }));
    }
    return { ok: true as const };
  }
  return { ok: false as const, message: site.t("core.admin.error") };
}

/** A day's hours as people read them: "11:00 a.m. – 3:00 p.m.". */
function dayText(text: string, locale: string, closed: string): string {
  const ranges = parseDayHours(text, "");
  if (ranges.length === 0) return closed;
  const time = (minutes: number) => formatTime(`${Math.floor((minutes % 1440) / 60)}:${String(minutes % 60).padStart(2, "0")}`, locale);
  return ranges.map((range) => `${time(range.opens)} – ${time(range.closes)}`).join(", ");
}

/** The special days saved, from yesterday on: older ones are dropped when the list is next saved. */
async function upcoming(tueely: ReturnType<typeof getTueely>, today: string): Promise<StoredSpecialDay[]> {
  const stored = (await tueely.settings.get<StoredSpecialDay[]>("core.specialHours")) ?? [];
  return byDate(stored.filter((entry) => typeof entry?.date === "string" && entry.date >= addDays(today, -1)));
}

const byDate = (days: readonly StoredSpecialDay[]) => [...days].sort((a, b) => a.date.localeCompare(b.date));

export default function HoursPage() {
  const data = useLoaderData<typeof loader>();
  const { today, fromConfig, hasConfigHours, special, words, times } = data;
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const saved = Object.fromEntries(data.week.map((day) => [day.day, readDayTimes(day.hours)]));
  const [week, setWeek] = useState(saved);
  const [change, setChange] = useState(readDayTimes("closed"));

  return (
    <AdminPage title={words.title} description={words.about} narrow>
      <ActionNotice result={result} saved={words.saved} />

      <AdminSection title={words.week} description={words.weekHint}>
        <Form method="post" key={JSON.stringify(saved)}>
          <input type="hidden" name="intent" value="week" />
          <ul>
            {data.week.map((day) => {
              const value = week[day.day] ?? readDayTimes(day.hours);
              return (
                <li key={day.day} className="border-t border-border py-2.5">
                  <HoursField name={day.day} label={day.name} value={value} onChange={(next) => setWeek((all) => ({ ...all, [day.day]: next }))} words={times}>
                    <Button
                      type="button"
                      tone="ghost"
                      className="hidden! px-3! sm:inline-flex!"
                      aria-label={`${words.copy}: ${day.name}`}
                      title={words.copy}
                      onClick={() => setWeek(Object.fromEntries(data.week.map((entry) => [entry.day, value])))}
                    >
                      <IconCopy className="size-4" />
                    </Button>
                  </HoursField>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-5">
            <Button disabled={busy}>{words.save}</Button>
            {!fromConfig && hasConfigHours ? (
              <Button tone="ghost" name="intent" value="reset" formNoValidate disabled={busy}>
                {words.fromConfig}
              </Button>
            ) : null}
          </div>
        </Form>
      </AdminSection>

      <AdminSection title={words.special} description={words.specialHint}>
        {special.length === 0 ? (
          <p className="text-[0.9375rem] text-muted-foreground">{words.none}</p>
        ) : (
          <ul>
            {special.map((entry) => (
              <li key={entry.date} className="flex items-start justify-between gap-4 border-t border-border py-3 first:border-t-0">
                <span className="text-[0.9375rem]">
                  <span className="font-semibold">{entry.name}</span>
                  {entry.note ? <span className="text-muted-foreground">, {entry.note}</span> : null}
                  <span className="type-figures block">{entry.shown}</span>
                </span>
                <ActionButton tone="ghost" fields={{ intent: "removeSpecial", date: entry.date }}>
                  {words.remove}
                </ActionButton>
              </li>
            ))}
          </ul>
        )}
        <Form method="post" className="mt-5 grid gap-4 rounded-[min(var(--radius-card),0.875rem)] bg-muted p-4 sm:p-5">
          <input type="hidden" name="intent" value="special" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={words.date}>{(ids) => <Input {...ids} type="date" name="date" min={today} required />}</Field>
            <Field label={words.note}>{(ids) => <Input {...ids} name="note" placeholder={words.notePlaceholder} maxLength={80} />}</Field>
          </div>
          <HoursField name="hours" label={words.special} hideLabel value={change} onChange={setChange} words={times} />
          <Button tone="ink" className="w-fit" disabled={busy}>
            {words.add}
          </Button>
        </Form>
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

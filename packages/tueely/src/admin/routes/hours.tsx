// Opening hours: the usual week, and dates that differ from it.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import {
  addDays,
  formatDate,
  isLocalDate,
  localDate,
  parseDayHours,
  parseOpeningHours,
  weekdayName,
  WEEKDAYS,
  type OpeningHours,
} from "../../core/index.js";
import { formText, getSiteHours, getTueely, logActivity, requireStaff, weekAsText, type StoredSpecialDay } from "../../server/index.js";
import { Button, Field, Input } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, adminTable } from "../index.js";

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
    special: stored.map((entry) => ({ ...entry, name: formatDate(entry.date, locale) })),
    words: {
      title: site.t("core.admin.hours"),
      about: site.t("core.admin.hoursAbout"),
      week: site.t("core.hours.week"),
      weekHint: site.t("core.hours.weekHint"),
      fromConfig: site.t("core.hours.fromConfig"),
      special: site.t("core.hours.special"),
      specialHint: site.t("core.hours.specialHint"),
      date: site.t("core.hours.date"),
      hours: site.t("core.hours.dayHours"),
      note: site.t("core.hours.note"),
      notePlaceholder: site.t("core.hours.notePlaceholder"),
      save: site.t("core.admin.save"),
      add: site.t("core.admin.add"),
      remove: site.t("core.admin.remove"),
      saved: site.t("core.admin.saved"),
      none: site.t("core.admin.none"),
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
      list = [...list, { date, hours: text, note: formText(form, "note", 80) }].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 100);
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

/** The special days saved, from yesterday on: older ones are dropped when the list is next saved. */
async function upcoming(tueely: ReturnType<typeof getTueely>, today: string): Promise<StoredSpecialDay[]> {
  const stored = (await tueely.settings.get<StoredSpecialDay[]>("core.specialHours")) ?? [];
  return stored.filter((entry) => typeof entry?.date === "string" && entry.date >= addDays(today, -1));
}

export default function HoursPage() {
  const { today, fromConfig, hasConfigHours, week, special, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <AdminPage title={words.title} description={words.about}>
      <ActionNotice result={result} saved={words.saved} />

      <AdminSection title={words.week} description={words.weekHint}>
        <Form method="post" className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="week" />
          {week.map((day) => (
            <Field key={day.day} label={day.name}>
              {(ids) => <Input {...ids} name={day.day} defaultValue={day.hours} maxLength={100} className="max-w-md font-mono" />}
            </Field>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy}>{words.save}</Button>
            {!fromConfig && hasConfigHours ? (
              <Button tone="ghost" name="intent" value="reset" disabled={busy}>
                {words.fromConfig}
              </Button>
            ) : null}
          </div>
        </Form>
      </AdminSection>

      <AdminSection title={words.special} description={words.specialHint}>
        {special.length === 0 ? (
          <p className="text-sm text-muted-foreground">{words.none}</p>
        ) : (
          <table className={adminTable.table}>
            <tbody>
              {special.map((entry) => (
                <tr key={entry.date} className={adminTable.row}>
                  <td className={adminTable.cell}>{entry.name}</td>
                  <td className={`${adminTable.cell} font-mono`}>{entry.hours}</td>
                  <td className={adminTable.cell}>{entry.note}</td>
                  <td className={`${adminTable.cell} text-right`}>
                    <Form method="post">
                      <input type="hidden" name="intent" value="removeSpecial" />
                      <input type="hidden" name="date" value={entry.date} />
                      <Button size="sm" tone="ghost" disabled={busy}>
                        {words.remove}
                      </Button>
                    </Form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Form method="post" className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="intent" value="special" />
          <Field label={words.date}>{(ids) => <Input {...ids} type="date" name="date" min={today} required />}</Field>
          <Field label={words.hours}>{(ids) => <Input {...ids} name="hours" placeholder="closed" maxLength={100} className="font-mono" />}</Field>
          <Field label={words.note}>{(ids) => <Input {...ids} name="note" placeholder={words.notePlaceholder} maxLength={80} />}</Field>
          <Button disabled={busy}>{words.add}</Button>
        </Form>
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };

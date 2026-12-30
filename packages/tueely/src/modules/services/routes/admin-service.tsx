// One service: its words, its times and its prices on the left, and on the
// right whether there's room, where its button leads and its photo.
import { useState } from "react";
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, JsonField, MarkdownEditor, MoneyInput, newRowId, PhotoField, RowsEditor, SaveBar, stay, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { currencyDigits, formatDays, isRecord, minorToDecimal, parseAmount, parseJson, readAddress, WEEKDAYS, weekdayName, type Weekday } from "../../../core/index.js";
import { editing, editingProblem, formChecked, formInteger, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff, staffPicture } from "../../../server/index.js";
import { Button, buttonClass, Field, IconExternalLink, IconPlus, Input, PictureButton, Select, Switch, TextArea } from "../../../ui/index.js";
import { AVAILABILITY, MOST_PRICES, MOST_TIMES, PRICE_KINDS, PRICE_UNITS, readPrices, readTimes, unitOf, type Availability, type OtherPrice, type PriceKind, type PriceUnit, type ServiceTime } from "../details.js";
import { SERVICES_VOCABULARY } from "../index.js";
import { copyService, deleteService, getService, listServiceGroups, saveService, servicePicture, type Service } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "service-form";
/** What the button's select says when it's left to the site, or when the address is typed. */
const [AUTO, OTHER] = ["", "other"];

const EMPTY: Omit<Service, "id" | "updatedAt"> = {
  groupId: null,
  slug: "",
  name: "",
  summary: "",
  body: "",
  imageUrl: null,
  imageAlt: "",
  durationMinutes: null,
  priceMinor: null,
  priceKind: "fixed",
  priceUnit: "",
  priceNote: "",
  prices: [],
  audience: "",
  times: [],
  startsOn: null,
  endsOn: null,
  availability: "",
  buttonHref: "",
  buttonLabel: "",
  isBookable: true,
  isFeatured: false,
  isVisible: true,
};

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "services.edit");
  const { db, site } = getTueely(context);
  const { currency, locale } = site.site;
  const found = params.id === "new" ? null : await getService(db, params.id ?? "");
  if (!found && params.id !== "new") throw new Response(site.t("services.problem.notFound"), { status: 404 });
  const service = found ?? EMPTY;
  const typed = (minor: number) => minorToDecimal(minor, currency);
  // The forms people can fill in, as their own module lists its pages.
  const [groups, forms = []] = await Promise.all([listServiceGroups(db), site.modules.find((mod) => mod.name === "forms")?.sitemapPaths?.(db, site.href)]);
  return {
    id: found?.id ?? null,
    lock: found ? editing("services.item", found.id, found.updatedAt) : null,
    service,
    price: service.priceMinor === null ? "" : typed(service.priceMinor),
    prices: service.prices.map(({ minor, ...price }) => ({ ...price, amount: typed(minor) })),
    currency,
    locale,
    days: WEEKDAYS.map((day) => ({ day, name: weekdayName(day, locale), short: weekdayName(day, locale, "short") })),
    groups,
    forms: forms.flatMap((form) => (typeof form === "string" ? [] : [{ href: form.path, title: form.title }])),
    pages: site.nav.map((link) => ({ href: link.href, label: link.label })),
    takesBookings: site.has("bookings"),
    address: found?.isVisible ? site.href("services.item", { service: found.slug }) : null,
    picture: found && (await staffPicture(context, request, staff, servicePicture(site, found))),
    back: { href: site.href("services.admin"), label: site.t("services.title") },
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, SERVICES_VOCABULARY, "services.field.", "services.kind.", "services.unit.", "services.button.", "services.availability.", "services.details", "services.deleteConfirm", "services.admin.") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "services.edit");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const id = params.id === "new" ? null : (params.id ?? null);
  const before = id ? await getService(db, id) : null;
  const no = (problem: string, field = problem) => ({ ok: false as const, field, message: site.t(`services.problem.${problem}`) });
  if (id && !before) return no("notFound");
  const log = (key: string, name: string) => logActivity(db, { actor: staff.name, module: "services", summary: site.t(key, { name }) });

  if (before && intent === "delete") {
    await deleteService(db, before.id);
    await log("services.activity.deleted", before.name);
    throw redirect(site.href("services.admin"));
  }
  if (before && intent === "copy") throw redirect(site.href("services.adminItem", { id: await copyService(db, before, site.t("services.admin.copied", { name: before.name })) }));

  const problem = before ? await editingProblem(tueely, form, editing("services.item", before.id, before.updatedAt)) : null;
  if (problem) return { ok: false as const, field: null, message: problem };
  const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, field: "photo", message: photoProblem(tueely, image.problem) };

  const amount = (text: unknown) => (typeof text === "string" ? parseAmount(text.trim(), currencyDigits(site.site.currency)) : null);
  const priceText = formText(form, "price", 30);
  const price = priceText ? amount(priceText) : null;
  if (priceText && price === null) return no("price");
  const lists = parseJson(formText(form, "lists", 50_000));
  const sent = isRecord(lists) ? lists : {};
  const prices = (Array.isArray(sent.prices) ? sent.prices : []).filter(isRecord).map((row) => ({ ...row, minor: amount(row.amount) })) as (Record<string, unknown> & { minor: number | null })[];
  if (prices.some((row) => row.label && row.minor === null)) return no("price", "prices");

  const leads = formText(form, "button", 500);
  const buttonHref = leads === OTHER ? formText(form, "buttonHref", 500) : leads;
  if (buttonHref && !readAddress(buttonHref)) return no("button");
  const [kind, availability] = [formText(form, "priceKind", 10) as PriceKind, formText(form, "availability", 10) as Availability];
  const group = formText(form, "group", 40);
  const name = formText(form, "name", 120);
  const saved = await saveService(db, id, {
    groupId: (await listServiceGroups(db)).some((entry) => entry.id === group) ? group : null,
    name,
    summary: formText(form, "summary", 300),
    audience: formText(form, "audience", 120),
    body: formText(form, "body", 50_000),
    imageUrl: image.url,
    imageAlt: formText(form, "imageAlt", 200),
    durationMinutes: formInteger(form, "duration"),
    times: readTimes(sent.times),
    startsOn: formText(form, "startsOn", 10) || null,
    endsOn: formText(form, "endsOn", 10) || null,
    availability: AVAILABILITY.includes(availability) ? availability : "",
    priceMinor: price,
    priceKind: PRICE_KINDS.includes(kind) ? kind : "fixed",
    priceUnit: unitOf(formText(form, "priceUnit", 10)),
    priceNote: formText(form, "priceNote", 300),
    prices: readPrices(prices),
    buttonHref,
    buttonLabel: formText(form, "buttonLabel", 40),
    isBookable: formChecked(form, "isBookable"),
    isFeatured: formChecked(form, "isFeatured"),
    isVisible: formChecked(form, "isVisible"),
  });
  if (!saved.ok) return no(saved.problem);
  await log(id ? "services.activity.saved" : "services.activity.added", name);
  if (!id) throw redirect(`${site.href("services.adminItem", { id: saved.id })}?saved`);
  return { ok: true as const };
}

type Data = Awaited<ReturnType<typeof loader>>;
type Words = Data["words"];
type EditedPrice = Omit<OtherPrice, "minor"> & { readonly amount: string };

export default function AdminService() {
  const data = useLoaderData<typeof loader>();
  const { id, lock, service, price, currency, locale, days, groups, forms, pages, takesBookings, address, back, words: w } = data;
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const [kind, setKind] = useState<PriceKind>(service.priceKind);
  const [amount, setAmount] = useState(price);
  const [times, setTimes] = useState<ServiceTime[]>([...service.times]);
  const [prices, setPrices] = useState<EditedPrice[]>([...data.prices]);
  const [leads, setLeads] = useState(service.buttonHref === "" || forms.some((form) => form.href === service.buttonHref) ? service.buttonHref : OTHER);
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  const isPriced = kind === "fixed" || kind === "from";
  return (
    <AdminPage
      title={id ? service.name : w["services.admin.add"]}
      back={back}
      actions={
        id ? (
          <>
            <ActionButton fields={{ intent: "copy" }}>{w["services.admin.copy"]}</ActionButton>
            {address ? (
              <a href={address} className={buttonClass("secondary", "sm")}>
                <IconExternalLink className="size-4" />
                {w["services.admin.see"]}
              </a>
            ) : null}
            <PictureButton picture={data.picture} tone="secondary" size="sm" />
          </>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <EditingLock editing={lock} form={FORM}>
        <Form method="post" encType="multipart/form-data" id={FORM} key={id ?? "new"} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <JsonField name="lists" value={{ times, prices }} />
          <div className="grid gap-6">
            <AdminSection>
              <div className="grid gap-5">
                <Field label={w["services.field.name"]} {...errorFor("name")}>
                  {(ids) => <Input {...ids} name="name" defaultValue={service.name} required maxLength={120} className="h-13! text-lg! font-semibold" />}
                </Field>
                <Field label={w["services.field.summary"]} hint={w["services.field.summaryHint"]}>
                  {(ids) => <TextArea {...ids} name="summary" defaultValue={service.summary} maxLength={300} rows={2} />}
                </Field>
                <Field label={w["services.field.audience"]} hint={w["services.field.audienceHint"]}>
                  {(ids) => <Input {...ids} name="audience" defaultValue={service.audience} maxLength={120} className="max-w-md" />}
                </Field>
                <MarkdownEditor name="body" label={w["services.field.body"]} defaultValue={service.body} rows={12} />
              </div>
            </AdminSection>

            <AdminSection title={w["services.admin.prices"]} flush>
              <div className="grid gap-5 px-5 py-6 sm:px-6">
                <div className="grid items-start gap-5 sm:grid-cols-3">
                  <Field label={w["services.field.priceKind"]}>
                    {(ids) => (
                      <Select {...ids} name="priceKind" value={kind} onChange={(event) => setKind(event.currentTarget.value as PriceKind)}>
                        {PRICE_KINDS.map((value) => (
                          <option key={value} value={value}>
                            {w[`services.kind.${value}`]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  {isPriced ? (
                    <>
                      <Field label={w["services.field.price"]} {...errorFor("price")}>
                        {(ids) => <MoneyInput {...ids} name="price" value={amount} onChange={setAmount} currency={currency} />}
                      </Field>
                      <Field label={w["services.field.unit"]}>{(ids) => <UnitSelect {...ids} name="priceUnit" defaultValue={service.priceUnit} words={w} />}</Field>
                    </>
                  ) : null}
                </div>
                <Field label={w["services.field.priceNote"]} hint={w["services.field.priceNoteHint"]}>
                  {(ids) => <Input {...ids} name="priceNote" defaultValue={service.priceNote} maxLength={300} />}
                </Field>
              </div>
              <div className="border-t border-border">
                <h3 className="px-5 pt-5 font-semibold sm:px-6">{w["services.admin.otherPrices"]}</h3>
                <p className="px-5 pb-3 text-sm text-muted-foreground sm:px-6">{w["services.admin.otherPricesAbout"]}</p>
                <RowsEditor rows={prices} onChange={setPrices} name={(row, index) => row.label || `${index + 1}`}>
                  {(row, change) => (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_8rem]">
                      <Input value={row.label} onChange={(event) => change({ label: event.target.value })} onKeyDown={stay} maxLength={100} aria-label={w["services.field.priceLabel"]} placeholder={w["services.field.priceLabel"]} className="max-sm:col-span-2" />
                      <MoneyInput value={row.amount} onChange={(next) => change({ amount: next })} currency={currency} label={w["services.field.price"]} />
                      <UnitSelect aria-label={w["services.field.unit"]} value={row.unit} onChange={(event) => change({ unit: event.currentTarget.value as PriceUnit })} words={w} />
                    </div>
                  )}
                </RowsEditor>
                {errorFor("prices").error ? <p className="px-5 pt-3 text-sm font-semibold text-danger sm:px-6">{errorFor("prices").error}</p> : null}
                <div className={`px-5 pb-5 pt-4 sm:px-6 ${prices.length > 0 ? "border-t border-border" : ""}`}>
                  <AddButton disabled={prices.length >= MOST_PRICES} onClick={() => setPrices([...prices, { id: newRowId(), label: "", amount: "", unit: "" }])}>
                    {w["services.admin.addPrice"]}
                  </AddButton>
                </div>
              </div>
            </AdminSection>

            <AdminSection title={w["services.admin.times"]} description={w["services.admin.timesAbout"]} flush>
              <RowsEditor rows={times} onChange={setTimes} name={(time, index) => formatDays(time.days, locale) || time.note || `${index + 1}`}>
                {(time, change) => <TimeFields time={time} change={change} days={days} words={w} />}
              </RowsEditor>
              <div className={`px-5 py-5 sm:px-6 ${times.length > 0 ? "border-t border-border" : ""}`}>
                <AddButton
                  disabled={times.length >= MOST_TIMES}
                  onClick={() => {
                    // A second one is often at the same hour on another day.
                    const last = times.at(-1);
                    setTimes([...times, { id: newRowId(), days: [], starts: last?.starts ?? "", ends: last?.ends ?? "", note: "" }]);
                  }}
                >
                  {w["services.admin.addTime"]}
                </AddButton>
              </div>
              <div className="grid gap-2 border-t border-border px-5 py-6 sm:px-6">
                <div className="grid max-w-md grid-cols-2 gap-4">
                  <Field label={w["services.field.startsOn"]}>{(ids) => <Input {...ids} name="startsOn" type="date" defaultValue={service.startsOn ?? ""} />}</Field>
                  <Field label={w["services.field.endsOn"]} {...errorFor("dates")}>
                    {(ids) => <Input {...ids} name="endsOn" type="date" defaultValue={service.endsOn ?? ""} />}
                  </Field>
                </div>
                <p className="text-[0.8125rem] leading-snug text-muted-foreground">{w["services.field.datesHint"]}</p>
              </div>
            </AdminSection>
          </div>

          <div className="grid gap-6">
            <AdminSection title={w["services.details"]}>
              <div className="grid gap-5">
                <Field label={w["services.field.availability"]} hint={w["services.field.availabilityHint"]}>
                  {(ids) => (
                    <Select {...ids} name="availability" defaultValue={service.availability}>
                      {AVAILABILITY.map((value) => (
                        <option key={value} value={value}>
                          {value ? w[`services.availability.${value}`] : w["services.field.availabilityNone"]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={w["services.field.duration"]} hint={w["services.field.durationHint"]}>
                  {(ids) => <Input {...ids} name="duration" type="number" inputMode="numeric" min={1} max={10_000} defaultValue={service.durationMinutes ?? ""} />}
                </Field>
                {groups.length > 0 ? (
                  <Field label={w["services.field.group"]}>
                    {(ids) => (
                      <Select {...ids} name="group" defaultValue={service.groupId ?? ""}>
                        <option value="">{w["services.admin.noGroup"]}</option>
                        {groups.map((group) => (
                          <option key={group.id} value={group.id}>
                            {group.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                ) : null}
                <Switch name="isVisible" value="1" defaultChecked={service.isVisible} label={w["services.field.visible"]} />
                {takesBookings ? <Switch name="isBookable" value="1" defaultChecked={service.isBookable} label={w["services.field.bookable"]} hint={w["services.field.bookableHint"]} /> : <input type="hidden" name="isBookable" value={service.isBookable ? "1" : ""} />}
                <Switch name="isFeatured" value="1" defaultChecked={service.isFeatured} label={w["services.field.featured"]} />
              </div>
            </AdminSection>
            <AdminSection title={w["services.admin.button"]}>
              <div className="grid gap-5">
                <Field label={w["services.field.button"]} {...(leads === OTHER ? {} : { hint: leads === AUTO ? w["services.field.buttonAuto"] : w["services.field.buttonHint"] })}>
                  {(ids) => (
                    <Select {...ids} name="button" value={leads} onChange={(event) => setLeads(event.currentTarget.value)}>
                      <option value={AUTO}>{w["services.button.auto"]}</option>
                      {forms.map((form) => (
                        <option key={form.href} value={form.href}>
                          {fillWords(w["services.button.form"], { name: form.title })}
                        </option>
                      ))}
                      <option value={OTHER}>{w["services.button.other"]}</option>
                    </Select>
                  )}
                </Field>
                {leads === OTHER ? (
                  <Field label={w["services.field.buttonHref"]} hint={fillWords(w["services.field.buttonHrefHint"], { example: pages[0]?.href ?? "/" })} {...errorFor("button")}>
                    {(ids) => (
                      <>
                        <Input {...ids} name="buttonHref" list={`${FORM}-pages`} defaultValue={forms.some((form) => form.href === service.buttonHref) ? "" : service.buttonHref} maxLength={500} required />
                        <datalist id={`${FORM}-pages`}>
                          {pages.map((page) => (
                            <option key={page.href} value={page.href}>
                              {page.label}
                            </option>
                          ))}
                        </datalist>
                      </>
                    )}
                  </Field>
                ) : null}
                {leads !== AUTO ? <Field label={w["services.field.buttonLabel"]}>{(ids) => <Input {...ids} name="buttonLabel" defaultValue={service.buttonLabel} maxLength={40} />}</Field> : null}
              </div>
            </AdminSection>
            <AdminSection>
              <div className="grid gap-4">
                <PhotoField name="image" label={w["services.field.photo"]} current={service.imageUrl} {...errorFor("photo")} />
                <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                  {(ids) => <Input {...ids} name="imageAlt" defaultValue={service.imageAlt} maxLength={200} />}
                </Field>
              </div>
            </AdminSection>
          </div>
        </Form>
        <SaveBar form={FORM}>
          {id ? (
            <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["services.deleteConfirm"], { name: service.name })}>
              {w.delete}
            </ActionButton>
          ) : null}
        </SaveBar>
      </EditingLock>
    </AdminPage>
  );
}

function AddButton({ children, ...button }: { readonly children: string; readonly disabled?: boolean; readonly onClick: () => void }) {
  return (
    <Button type="button" tone="secondary" {...button}>
      <IconPlus className="size-4.5" />
      {children}
    </Button>
  );
}

function UnitSelect({ words: w, ...select }: React.ComponentProps<typeof Select> & { readonly words: Words }) {
  return (
    <Select {...select}>
      {PRICE_UNITS.map((unit) => (
        <option key={unit} value={unit}>
          {w[`services.unit.${unit || "all"}`]}
        </option>
      ))}
    </Select>
  );
}

/** The days as buttons that stay pressed, then from when to when, and what this time is. */
function TimeFields({ time, change, days, words: w }: { readonly time: ServiceTime; readonly change: (next: Partial<ServiceTime>) => void; readonly days: Data["days"]; readonly words: Words }) {
  const toggle = (day: Weekday, on: boolean) => change({ days: WEEKDAYS.filter((other) => (other === day ? on : time.days.includes(other))) });
  return (
    <div className="grid gap-2.5">
      <fieldset className="grid max-w-md grid-cols-7 gap-1">
        <legend className="sr-only">{w["services.field.days"]}</legend>
        {days.map(({ day, name, short }) => (
          <label
            key={day}
            className="relative grid min-h-10 cursor-pointer place-items-center rounded-[min(var(--radius-control),0.625rem)] border border-border bg-card text-sm font-semibold transition-colors hover:border-muted-foreground/60 has-checked:border-ink has-checked:bg-ink has-checked:text-ink-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type="checkbox" checked={time.days.includes(day)} onChange={(event) => toggle(day, event.target.checked)} aria-label={name} className="absolute inset-0 size-full cursor-pointer appearance-none rounded-[inherit] outline-none" />
            {short}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[8.5rem_8.5rem_minmax(0,1fr)]">
        <Input type="time" value={time.starts} onChange={(event) => change({ starts: event.target.value })} onKeyDown={stay} aria-label={w["services.field.starts"]} />
        <Input type="time" value={time.ends} onChange={(event) => change({ ends: event.target.value })} onKeyDown={stay} aria-label={w["services.field.ends"]} />
        <Input value={time.note} onChange={(event) => change({ note: event.target.value })} onKeyDown={stay} maxLength={80} aria-label={w["services.field.timeNote"]} placeholder={w["services.field.timeNote"]} className="max-sm:col-span-2" />
      </div>
    </div>
  );
}

// Sending orders by post or courier: whether the site offers it, what it
// costs to each place, what can go, and what checkout says about it.
import { useState } from "react";
import { Form, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, JsonField, MoneyInput, newRowId, RowsEditor, SaveBar, stay, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { countryName, currencyDigits, isRecord, listCountries, minorToDecimal, parseAmount, parseJson, readText, regionsOf } from "../../../core/index.js";
import { editing, editingProblem, formChecked, formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, Checkbox, ChoiceCard, Field, formatPrice, IconClose, IconPlus, Input, Notice, Select, Switch, TextArea } from "../../../ui/index.js";
import { listCategoriesForAdmin } from "../../catalog/server.js";
import { ORDERING_VOCABULARY } from "../index.js";
import { MOST_RATES, orderingConfig, readShipping } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const FORM = "shipping-form";
/** The page that's locked while someone changes it. There's only one. */
const LOCK = editing("ordering.shipping", "page");

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.shipping");
  const tueely = getTueely(context);
  const { db, site, settings } = tueely;
  const { currency, locale, contact } = site.site;
  const [stored, config, categories] = await Promise.all([settings.get<unknown>("ordering.shipping"), orderingConfig(tueely), listCategoriesForAdmin(db)]);
  const { rates, ...plan } = readShipping(stored);
  /** Nothing written where there's nothing to pay. */
  const typed = (minor: number) => (minor > 0 ? minorToDecimal(minor, currency) : "");
  const home = contact?.address?.country ?? "";
  // The business's own country first, with its provinces: most parcels stay there.
  const countries = listCountries(locale).sort((a, b) => Number(b.code === home) - Number(a.code === home));
  return {
    lock: LOCK,
    plan,
    rates: rates.map(({ priceMinor, eachMinor, freeOverMinor, taxRate, ...rate }) => ({
      ...rate,
      price: minorToDecimal(priceMinor, currency),
      each: typed(eachMinor),
      freeOver: typed(freeOverMinor),
      tax: taxRate === null ? "" : String(taxRate / 100),
    })),
    home: home ? countryName(home, locale) : "",
    homeCode: home,
    countries: countries.map((country) => ({ ...country, regions: regionsOf(country.code) })),
    categories: categories.map((category) => ({ id: category.id, name: category.name })),
    currency,
    locale,
    usualTax: String(config.pricing.taxRate / 100),
    takesCards: config.payOnline,
    title: site.t("ordering.admin.shipping"),
    about: site.t("ordering.admin.shippingAbout"),
    words: wordsUnder(site.t, ORDERING_VOCABULARY, "ordering.shippingPage."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "ordering.shipping");
  const tueely = getTueely(context);
  const { db, site, settings } = tueely;
  const form = await request.formData();
  const problem = await editingProblem(tueely, form, LOCK);
  if (problem) return { ok: false as const, rate: null, message: problem };
  const digits = currencyDigits(site.site.currency);
  const sent = parseJson(formText(form, "lists", 100_000));
  const typed = isRecord(sent) && Array.isArray(sent.rates) ? sent.rates.filter(isRecord) : [];
  const rates = [];
  for (const row of typed) {
    const name = readText(row.name, 60) || site.t("ordering.shippingPage.standard");
    const amount = (key: string) => parseAmount(readText(row[key], 16) || "0", digits);
    const [priceMinor, eachMinor, freeOverMinor] = [readText(row.price, 16) ? amount("price") : null, amount("each"), amount("freeOver")];
    const tax = readText(row.tax, 8).replace(/\s*%$/, "");
    const taxRate = tax ? parseAmount(tax, 2) : undefined;
    // An amount that can't be read would send parcels for nothing.
    if (priceMinor === null || eachMinor === null || freeOverMinor === null || taxRate === null || (taxRate ?? 0) > 5000) {
      return { ok: false as const, rate: readText(row.id, 24), message: site.t("ordering.shippingPage.badAmount", { name }) };
    }
    rates.push({ ...row, name, priceMinor, eachMinor, freeOverMinor, taxRate: taxRate ?? null });
  }
  await settings.set(
    "ordering.shipping",
    readShipping({
      on: formChecked(form, "on"),
      rates,
      categories: formText(form, "what", 10) === "some" ? form.getAll("category") : [],
      isTaxed: formChecked(form, "isTaxed"),
      note: formText(form, "note", 300),
    }),
  );
  await logActivity(db, { actor: staff.name, module: "ordering", summary: site.t("ordering.activity.shipping") });
  return { ok: true as const, rate: null, message: null };
}

type Data = Awaited<ReturnType<typeof loader>>;
type EditedRate = Data["rates"][number];

export default function AdminShipping() {
  const data = useLoaderData<typeof loader>();
  const { plan, currency, words: w } = data;
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const fresh = (): EditedRate => ({ id: newRowId(), on: true, name: data.rates.length === 0 ? w["ordering.shippingPage.standard"] : "", places: data.homeCode && data.rates.length === 0 ? [data.homeCode] : [], price: "", each: "", freeOver: "", takes: "", tax: "" });
  const [rates, setRates] = useState<EditedRate[]>([...data.rates]);
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState(result);
  const [what, setWhat] = useState(plan.categories.length > 0 ? "some" : "all");
  // Opens the price with something wrong in it, once.
  if (asked !== result) {
    setAsked(result);
    if (result?.rate) setOpen(result.rate);
  }
  const names = new Map(data.countries.flatMap((country) => [[country.code, country.name] as const, ...country.regions.map((region) => [`${country.code}-${region.code}`, region.name] as const)]));
  const placesOf = (rate: EditedRate) => {
    const known = rate.places.map((place) => names.get(place) ?? place);
    return known.length === 0 ? w["ordering.shippingPage.everywhere"] : known.length > 3 ? `${known.slice(0, 2).join(", ")} +${known.length - 2}` : known.join(", ");
  };
  /** An amount as people see it, or as it's typed while it can't be read. */
  const shown = (typed: string) => {
    const minor = parseAmount(typed || "0", currencyDigits(currency));
    return minor === null ? typed : formatPrice(minor, currency, data.locale, { round: true });
  };
  const priceOf = (rate: EditedRate) =>
    [
      rate.each ? fillWords(w["ordering.shippingPage.then"], { price: shown(rate.price), each: shown(rate.each) }) : shown(rate.price),
      rate.freeOver ? fillWords(w["ordering.shippingPage.freeFrom"], { price: shown(rate.freeOver) }) : "",
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <AdminPage title={data.title} description={data.about}>
      <ActionNotice result={result?.ok === false ? { ok: false, message: result.message } : result ? { ok: true } : null} saved={word("core.admin.saved")} />
      <UnsavedGuard form={FORM} />
      <div className="flex max-w-4xl flex-col gap-6">
        <EditingLock editing={data.lock} form={FORM}>
          <Form method="post" id={FORM} className="grid gap-6">
            <JsonField name="lists" value={{ rates }} />
            <AdminSection>
              <Switch name="on" value="1" defaultChecked={plan.on} label={<span className="text-base">{w["ordering.shippingPage.on"]}</span>} hint={w["ordering.shippingPage.onHint"]} />
              {data.takesCards ? null : (
                <div className="mt-5">
                  <Notice>{w["ordering.shippingPage.needsCard"]}</Notice>
                </div>
              )}
            </AdminSection>

            <AdminSection title={w["ordering.shippingPage.rates"]} description={w["ordering.shippingPage.ratesAbout"]} flush>
              <RowsEditor rows={rates} onChange={setRates} opens open={open} onOpen={setOpen} name={(rate) => rate.name || w["ordering.shippingPage.standard"]} about={(rate) => `${placesOf(rate)}: ${priceOf(rate)}`}>
                {(rate, change) => <RateFields rate={rate} change={change} data={data} names={names} />}
              </RowsEditor>
              <div className={`p-4 sm:px-6 sm:py-5 ${rates.length > 0 ? "border-t border-border" : ""}`}>
                <Button
                  type="button"
                  tone="secondary"
                  disabled={rates.length >= MOST_RATES}
                  onClick={() => {
                    const rate = fresh();
                    setRates([...rates, rate]);
                    setOpen(rate.id);
                  }}
                >
                  <IconPlus className="size-4.5" />
                  {w["ordering.shippingPage.addRate"]}
                </Button>
              </div>
            </AdminSection>

            {data.categories.length > 1 ? (
              <AdminSection title={w["ordering.shippingPage.what"]}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ChoiceCard name="what" value="all" title={w["ordering.shippingPage.everything"]} checked={what === "all"} onChange={() => setWhat("all")} />
                  <ChoiceCard name="what" value="some" title={w["ordering.shippingPage.some"]} checked={what === "some"} onChange={() => setWhat("some")} />
                </div>
                <fieldset hidden={what === "all"} className="mt-5">
                  <legend className="mb-4 text-[0.8125rem] text-muted-foreground">{w["ordering.shippingPage.someHint"]}</legend>
                  <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {data.categories.map((category) => (
                      <Checkbox key={category.id} name="category" value={category.id} label={category.name} defaultChecked={plan.categories.includes(category.id)} />
                    ))}
                  </div>
                </fieldset>
              </AdminSection>
            ) : null}

            <AdminSection title={w["ordering.shippingPage.checkout"]}>
              <div className="grid gap-6">
                <Field label={w["ordering.shippingPage.note"]} hint={w["ordering.shippingPage.noteHint"]}>
                  {(ids) => <TextArea {...ids} name="note" defaultValue={plan.note} maxLength={300} rows={2} />}
                </Field>
                {data.usualTax === "0" ? <input type="hidden" name="isTaxed" value={plan.isTaxed ? "1" : ""} /> : <Checkbox name="isTaxed" value="1" defaultChecked={plan.isTaxed} label={w["ordering.shippingPage.isTaxed"]} />}
              </div>
            </AdminSection>
          </Form>
          <SaveBar form={FORM} />
        </EditingLock>
      </div>
    </AdminPage>
  );
}

function RateFields({ rate, change, data, names }: { readonly rate: EditedRate; readonly change: (next: Partial<EditedRate>) => void; readonly data: Data; readonly names: ReadonlyMap<string, string> }) {
  const { words: w, currency } = data;
  const { places } = rate;
  const withRegions = data.countries.filter((country) => country.regions.length > 0);
  const others = data.countries.filter((country) => country.regions.length === 0);
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={w["ordering.shippingPage.name"]}>{(ids) => <Input {...ids} value={rate.name} onChange={(event) => change({ name: event.target.value })} onKeyDown={stay} maxLength={60} placeholder={w["ordering.shippingPage.standard"]} />}</Field>
        <Field label={w["ordering.shippingPage.takes"]}>{(ids) => <Input {...ids} value={rate.takes} onChange={(event) => change({ takes: event.target.value })} onKeyDown={stay} maxLength={80} placeholder={w["ordering.shippingPage.takesExample"]} />}</Field>
      </div>

      <Field label={w["ordering.shippingPage.places"]} hint={places.length === 0 ? w["ordering.shippingPage.everywhereHint"] : undefined}>
        {(ids) => (
          <div className="grid gap-2.5">
            <ul className="flex flex-wrap gap-2">
              {places.length === 0 ? <li className="rounded-full bg-foreground/10 px-3.5 py-1.5 text-sm font-semibold">{w["ordering.shippingPage.everywhere"]}</li> : null}
              {places.map((place) => {
                const name = names.get(place) ?? place;
                return (
                  <li key={place} className="flex items-center rounded-full bg-foreground/10 pl-3.5 text-sm font-semibold">
                    {name}
                    <button
                      type="button"
                      aria-label={fillWords(w["ordering.shippingPage.takeOut"], { name })}
                      onClick={() => change({ places: places.filter((other) => other !== place) })}
                      className="tap-box ml-1 grid size-8 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    >
                      <IconClose className="size-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {/* Choosing one adds it, so it's always back on its first line. */}
            <Select {...ids} value="" onChange={(event) => (event.target.value && !places.includes(event.target.value) ? change({ places: [...places, event.target.value] }) : undefined)} className="sm:max-w-sm">
              <option value="">{w["ordering.shippingPage.addPlace"]}</option>
              {withRegions.map((country) => (
                <optgroup key={country.code} label={country.name}>
                  <option value={country.code}>{fillWords(w["ordering.shippingPage.whole"], { country: country.name })}</option>
                  {country.regions.map((region) => (
                    <option key={region.code} value={`${country.code}-${region.code}`}>
                      {region.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              <optgroup label={w["ordering.shippingPage.otherCountries"]}>
                {others.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </optgroup>
            </Select>
          </div>
        )}
      </Field>

      <div className="grid items-start gap-5 sm:grid-cols-3">
        <Field label={w["ordering.shippingPage.price"]} hint={w["ordering.shippingPage.priceHint"]}>
          {(ids) => <MoneyInput {...ids} value={rate.price} onChange={(price) => change({ price })} currency={currency} />}
        </Field>
        <Field label={w["ordering.shippingPage.each"]} hint={w["ordering.shippingPage.eachHint"]}>
          {(ids) => <MoneyInput {...ids} value={rate.each} onChange={(each) => change({ each })} currency={currency} />}
        </Field>
        <Field label={w["ordering.shippingPage.freeOver"]} hint={w["ordering.shippingPage.freeOverHint"]}>
          {(ids) => <MoneyInput {...ids} value={rate.freeOver} onChange={(freeOver) => change({ freeOver })} currency={currency} />}
        </Field>
      </div>

      <Field label={w["ordering.shippingPage.tax"]} hint={fillWords(w["ordering.shippingPage.taxHint"], { rate: data.usualTax })}>
        {(ids) => <Input {...ids} value={rate.tax} onChange={(event) => change({ tax: event.target.value })} onKeyDown={stay} inputMode="decimal" maxLength={8} placeholder={data.usualTax} className="type-figures max-w-32" />}
      </Field>
    </>
  );
}

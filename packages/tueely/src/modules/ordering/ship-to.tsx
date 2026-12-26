// Where a parcel goes, at checkout. What it asks follows the country: a
// province from a list, a ZIP code, or a line to type a region in.
import type { PostalAddress } from "../../core/index.js";
import { ChoiceGroup, Field, Input, Select } from "../../ui/index.js";
import type { ShipToChoices } from "./shipping.js";

export interface ShipToProps {
  readonly choices: ShipToChoices;
  readonly value: PostalAddress;
  readonly onChange: (next: Partial<PostalAddress>) => void;
  /** What the server had to say about a part of it. */
  readonly error: (field: string) => string | undefined;
}

export function ShipTo({ choices, value, onChange, error }: ShipToProps) {
  const { countries, regions, words } = choices;
  const { country } = value;
  const listed = regions[country];
  return (
    <ChoiceGroup legend={words.title} hint={choices.only}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-6">
        {choices.only ? (
          <input type="hidden" name="country" value={country} />
        ) : (
          <Field label={words.country} error={error("country")} className="col-span-2 sm:col-span-6">
            {(ids) => (
              <Select {...ids} name="country" autoComplete="shipping country" value={country} onChange={(event) => onChange({ country: event.target.value, region: "" })}>
                {countries.map((entry) => (
                  <option key={entry.code} value={entry.code}>
                    {entry.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label={words.line1} error={error("line1")} className="col-span-2 sm:col-span-4">
          {(ids) => <Input {...ids} name="line1" autoComplete="shipping address-line1" required maxLength={120} value={value.line1} onChange={(event) => onChange({ line1: event.target.value })} />}
        </Field>
        <Field label={words.line2} className="col-span-2">
          {(ids) => <Input {...ids} name="line2" autoComplete="shipping address-line2" maxLength={80} value={value.line2} onChange={(event) => onChange({ line2: event.target.value })} />}
        </Field>
        <Field label={words.city} error={error("city")} className="col-span-2">
          {(ids) => <Input {...ids} name="city" autoComplete="shipping address-level2" required maxLength={80} value={value.city} onChange={(event) => onChange({ city: event.target.value })} />}
        </Field>
        <Field label={choices.regionWords[country] ?? words.region} error={error("region")} className="sm:col-span-2">
          {(ids) =>
            listed ? (
              <Select {...ids} name="region" autoComplete="shipping address-level1" required value={value.region} onChange={(event) => onChange({ region: event.target.value })}>
                <option value="">{words.choose}</option>
                {listed.map((region) => (
                  <option key={region.code} value={region.code}>
                    {region.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Input {...ids} name="region" autoComplete="shipping address-level1" maxLength={60} value={value.region} onChange={(event) => onChange({ region: event.target.value })} />
            )
          }
        </Field>
        <Field label={choices.codeWords[country] ?? words.postalCode} error={error("postalCode")} className="sm:col-span-2">
          {(ids) => (
            <Input {...ids} name="postalCode" autoComplete="shipping postal-code" required={choices.needsCode.includes(country)} maxLength={12} value={value.postalCode} onChange={(event) => onChange({ postalCode: event.target.value })} />
          )}
        </Field>
      </div>
    </ChoiceGroup>
  );
}

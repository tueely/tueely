// Who's carrying an order and how to follow it, as staff fill it in. The
// link is only asked for when it can't be made from the number.
import { useState } from "react";
import { Field, Input, Select } from "../../ui/index.js";
import type { Tracking } from "./shipping.js";

/** The choice for a carrier that isn't on the list. */
export const OTHER_CARRIER = "other";

export interface TrackingFieldsProps {
  /** Those on the list, and whether a number is enough to follow what they carry. */
  readonly carriers: ReadonlyArray<{ readonly name: string; readonly hasLink: boolean }>;
  readonly tracking: Tracking | null;
  /** The one to start on when nothing's been said yet. */
  readonly start?: string;
  readonly words: Readonly<Record<"ordering.send.carrier" | "ordering.send.other" | "ordering.send.otherName" | "ordering.send.number" | "ordering.send.link" | "ordering.send.linkHint" | "ordering.checkout.choose", string>>;
}

export function TrackingFields({ carriers, tracking, start = "", words: w }: TrackingFieldsProps) {
  const isListed = (name: string) => carriers.some((carrier) => carrier.name === name);
  const [carrier, setCarrier] = useState(tracking ? (isListed(tracking.carrier) ? tracking.carrier : OTHER_CARRIER) : start);
  const asksForLink = carrier === OTHER_CARRIER || carriers.some((entry) => entry.name === carrier && !entry.hasLink);
  return (
    <>
      <Field label={w["ordering.send.carrier"]}>
        {(ids) => (
          <Select {...ids} name="carrier" value={carrier} onChange={(event) => setCarrier(event.target.value)}>
            <option value="">{w["ordering.checkout.choose"]}</option>
            {carriers.map((entry) => (
              <option key={entry.name}>{entry.name}</option>
            ))}
            <option value={OTHER_CARRIER}>{w["ordering.send.other"]}</option>
          </Select>
        )}
      </Field>
      {carrier === OTHER_CARRIER ? (
        <Field label={w["ordering.send.otherName"]}>{(ids) => <Input {...ids} name="otherCarrier" defaultValue={tracking && !isListed(tracking.carrier) ? tracking.carrier : ""} maxLength={60} />}</Field>
      ) : null}
      <Field label={w["ordering.send.number"]}>{(ids) => <Input {...ids} name="number" defaultValue={tracking?.number} maxLength={60} autoComplete="off" spellCheck={false} className="type-figures" />}</Field>
      {asksForLink ? (
        <Field label={w["ordering.send.link"]} hint={w["ordering.send.linkHint"]}>
          {(ids) => <Input {...ids} name="link" defaultValue={tracking?.url} maxLength={500} inputMode="url" placeholder="https://" autoComplete="off" />}
        </Field>
      ) : null}
    </>
  );
}

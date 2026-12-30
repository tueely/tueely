// An amount of money as staff type it, "12.50", with its currency beside it.
import { Input } from "../ui/index.js";
import { stay } from "./photo-picker.js";

export interface MoneyInputProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** "CAD" */
  readonly currency: string;
  /** When there's no label beside it. */
  readonly label?: string;
  readonly id?: string;
  readonly name?: string;
}

export function MoneyInput({ value, onChange, currency, label, ...input }: MoneyInputProps) {
  return (
    <span className="relative block">
      <Input {...input} value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={stay} inputMode="decimal" maxLength={16} {...(label ? { "aria-label": label, placeholder: label } : {})} className="type-figures pr-14!" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center text-sm text-muted-foreground">
        {currency}
      </span>
    </span>
  );
}

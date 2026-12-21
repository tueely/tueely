// A photo field for admin forms: the current photo, a file to upload, or an
// address to use. The action reads it with readImageField from tueely/server.
import { Checkbox, Field, Input } from "./form.js";

export interface ImageFieldProps {
  /** The field's name; the form sends <name>File, <name>Url and <name>Remove. */
  readonly name: string;
  readonly label: string;
  readonly current: string | null;
  readonly words: { readonly upload: string; readonly url: string; readonly remove: string; readonly hint: string };
  readonly error?: string;
}

export function ImageField({ name, label, current, words, error }: ImageFieldProps) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-medium text-foreground">{label}</legend>
      {current ? <img src={current} alt="" className="h-32 w-fit max-w-full rounded-md border border-border object-cover" /> : null}
      <Field label={words.upload} hint={words.hint} {...(error ? { error } : {})}>
        {(ids) => <Input {...ids} type="file" name={`${name}File`} accept="image/jpeg,image/png,image/webp,image/avif" className="py-1.5" />}
      </Field>
      <Field label={words.url}>{(ids) => <Input {...ids} name={`${name}Url`} defaultValue={current ?? ""} placeholder="https://" />}</Field>
      {current ? <Checkbox name={`${name}Remove`} label={words.remove} /> : null}
    </fieldset>
  );
}

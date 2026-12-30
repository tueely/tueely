// Writing a quote, or pasting one the way it was sent. One field is enough:
// who said it is read from the last line, as on a wall. See quotes.ts.
import { Form } from "react-router";
import { AdminSection, PhotoField } from "../../admin/index.js";
import { Button, Field, IconPlus, Input, TextArea } from "../../ui/index.js";

type Problem = { readonly error?: string };

export interface WriteQuoteProps {
  /** What was wrong with the "quote", or the "quotePicture". */
  readonly errorFor: (field: string) => Problem;
  readonly words: Readonly<Record<string, string>>;
}

export function WriteQuote({ errorFor, words: w }: WriteQuoteProps) {
  const wrong = errorFor("quotePicture");
  return (
    <AdminSection title={w["channels.admin.quote"]!} description={w["channels.admin.quoteAbout"]}>
      <Form method="post" encType="multipart/form-data" preventScrollReset className="grid gap-5">
        <input type="hidden" name="intent" value="write" />
        <Field label={w["channels.field.quote"]!} hint={w["channels.field.quoteHint"]!} {...errorFor("quote")}>
          {(ids) => <TextArea {...ids} name="text" rows={6} maxLength={20_000} dir="auto" className="text-lg!" />}
        </Field>
        <details className="group" open={wrong.error !== undefined}>
          <summary className="tap-box inline-flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
            <IconPlus className="size-4.5 transition-transform group-open:rotate-45" />
            {w["channels.admin.quoteMore"]}
          </summary>
          <div className="grid items-start gap-5 pt-5 sm:grid-cols-2">
            <PhotoField name="image" label={w["channels.field.quotePicture"]!} hint={w["channels.field.quotePictureHint"]!} current={null} shape="aspect-[4/5]" fit="contain" toSend uploadsOnly {...wrong} />
            <Field label={w["channels.field.tags"]!} hint={w["channels.field.quoteTags"]!}>
              {(ids) => <Input {...ids} name="tags" maxLength={400} dir="auto" />}
            </Field>
          </div>
        </details>
        <p>
          <Button type="submit">{w["channels.admin.quoteAdd"]}</Button>
        </p>
      </Form>
    </AdminSection>
  );
}

// The form to apply, on a job's own page and at the end of the list.
import { Form, useNavigation } from "react-router";
import { BotTrap, Button, Field, Input, Notice, TextArea, useAnswer } from "../../ui/index.js";
import type { ApplyResult, ApplyWords } from "./page.js";

export function ApplyForm({ words: w, result, title, intro }: { readonly words: ApplyWords; readonly result: ApplyResult | undefined; readonly title: string; readonly intro?: string }) {
  const sending = useNavigation().state === "submitting";
  const answer = useAnswer(result);
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);
  if (result?.ok) {
    return (
      <div ref={answer} tabIndex={-1} className="outline-none">
        <h2 className="display-lg">{result.title}</h2>
        <p className="mt-4 max-w-lg text-lg leading-relaxed">{result.text}</p>
      </div>
    );
  }
  return (
    <Form ref={answer} method="post" preventScrollReset className="relative grid gap-5">
      <BotTrap />
      <div>
        <h2 className="display-md">{title}</h2>
        {intro ? <p className="mt-3 leading-relaxed text-muted-foreground">{intro}</p> : null}
      </div>
      {result && !result.field ? <Notice tone="danger">{result.message}</Notice> : null}
      <Field label={w["jobs.apply.name"]} error={error("name")}>
        {(ids) => <Input {...ids} name="name" autoComplete="name" maxLength={80} required />}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={w["jobs.apply.email"]} error={error("email")}>
          {(ids) => <Input {...ids} name="email" type="email" autoComplete="email" maxLength={160} required />}
        </Field>
        <Field label={w["jobs.apply.phone"]}>{(ids) => <Input {...ids} name="phone" type="tel" autoComplete="tel" maxLength={30} />}</Field>
      </div>
      <Field label={w["jobs.apply.message"]} hint={w["jobs.apply.messageHint"]} error={error("message")}>
        {(ids) => <TextArea {...ids} name="message" rows={6} maxLength={4000} required />}
      </Field>
      <Field label={w["jobs.apply.link"]} hint={w["jobs.apply.linkHint"]} error={error("link")}>
        {(ids) => <Input {...ids} name="link" type="url" placeholder="https://" maxLength={500} />}
      </Field>
      <Button size="lg" disabled={sending} className="w-fit">
        {sending ? w["jobs.apply.sending"] : w["jobs.apply.send"]}
      </Button>
    </Form>
  );
}

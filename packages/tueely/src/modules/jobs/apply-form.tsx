// The form to apply, on a job's own page and at the end of the list.
import { Form, useNavigation } from "react-router";
import { AttachmentInput, BotTrap, Button, Field, Input, Notice, TextArea, useAnswer } from "../../ui/index.js";
import type { ApplyResult, ApplyWords } from "./page.js";

/** The columns of the jobs page. The form at its end keeps to them. */
export const JOB_COLUMNS = "gap-x-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_1.75rem]";

export interface ApplyFormProps {
  readonly words: ApplyWords;
  readonly result: ApplyResult | undefined;
  readonly title: string;
  readonly intro?: string;
  /** Across the page, with the heading beside the questions. */
  readonly wide?: boolean;
}

export function ApplyForm({ words: w, result, title, intro, wide }: ApplyFormProps) {
  const sending = useNavigation().state === "submitting";
  const answer = useAnswer(result);
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);
  const columns = wide ? `grid gap-y-8 ${JOB_COLUMNS}` : "grid gap-y-5";
  const heading = wide ? "display-lg" : "display-md";
  const beside = wide ? "lg:col-span-2" : "";
  if (result?.ok) {
    return (
      <div ref={answer} tabIndex={-1} className={`outline-none ${columns}`}>
        <h2 className="display-lg">{result.title}</h2>
        <p className={`max-w-lg text-lg leading-relaxed ${beside}`}>{result.text}</p>
      </div>
    );
  }
  return (
    <Form ref={answer} method="post" encType="multipart/form-data" preventScrollReset className={`relative ${columns}`}>
      <div>
        <h2 className={heading}>{title}</h2>
        {intro ? <p className={wide ? "mt-4 max-w-md text-lg leading-relaxed text-muted-foreground" : "mt-3 leading-relaxed text-muted-foreground"}>{intro}</p> : null}
      </div>
      <div className={`grid content-start gap-5 ${beside}`}>
        <BotTrap />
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
        {w.attach === null ? null : (
          <Field label={w["jobs.apply.cv"]} hint={w.attach} error={error("cv")}>
            {(ids) => <AttachmentInput {...ids} name="cv" />}
          </Field>
        )}
        <Field label={w[w.attach === null ? "jobs.apply.link" : "jobs.apply.linkWork"]} hint={w["jobs.apply.linkHint"]} error={error("link")}>
          {(ids) => <Input {...ids} name="link" type="url" placeholder="https://" maxLength={500} />}
        </Field>
        <Button size="lg" disabled={sending} className="mt-1 w-fit">
          {sending ? w["jobs.apply.sending"] : w["jobs.apply.send"]}
        </Button>
      </div>
    </Form>
  );
}

// The form on the contact and quote pages.
import { Form, Link, useActionData, useNavigation } from "react-router";
import { BotTrap, Button, buttonClass, Field, Input, Notice, TextArea, useAnswer } from "../../ui/index.js";
import type { EnquiryWords } from "./page.js";
import type { EnquiryAnswer } from "./server.js";

export interface EnquiryFormProps {
  readonly kind: "message" | "quote";
  readonly words: EnquiryWords;
  readonly open: boolean;
  readonly dates: { readonly min: string; readonly max: string };
  /** The page's own address, to send another. */
  readonly href: string;
  /** What the message starts with, when another page sent them here about something. */
  readonly start: string;
}

export function EnquiryForm({ kind, words: w, open, dates, href, start }: EnquiryFormProps) {
  const result = useActionData<EnquiryAnswer>();
  const answer = useAnswer(result);
  const navigation = useNavigation();
  const sending = navigation.state === "submitting";
  const error = (field: string) => (result && !result.ok && result.field === field ? result.message : undefined);

  if (result?.ok) {
    return (
      <section ref={answer} tabIndex={-1} className="tone-brand rounded-card p-7 outline-none sm:p-12">
        <h2 className="display-lg">{w["enquiries.sentTitle"]}</h2>
        <p className="mt-4 max-w-xl text-lg leading-relaxed sm:text-xl">{result.message}</p>
        <Link to={href} className={`${buttonClass("outline")} mt-8`}>
          {w["enquiries.sendAnother"]}
        </Link>
      </section>
    );
  }
  if (!open) return <Notice tone="info">{w["enquiries.closed"]}</Notice>;
  return (
    <Form ref={answer} method="post" className="relative grid gap-5 sm:grid-cols-2">
      <BotTrap />
      {result && !result.field ? (
        <Notice tone="danger" className="sm:col-span-2">
          {result.message}
        </Notice>
      ) : null}
      <Field label={w["enquiries.name"]} error={error("name")} className="sm:col-span-2">
        {(props) => <Input {...props} name="name" autoComplete="name" maxLength={80} required />}
      </Field>
      <Field label={w["enquiries.phone"]} hint={w["enquiries.reachHint"]} error={error("phone")}>
        {(props) => <Input {...props} name="phone" type="tel" autoComplete="tel" maxLength={30} />}
      </Field>
      <Field label={w["enquiries.email"]} error={error("email")}>
        {(props) => <Input {...props} name="email" type="email" autoComplete="email" maxLength={120} />}
      </Field>
      {kind === "quote" ? (
        <>
          <Field label={w["enquiries.date"]} error={error("date")}>
            {(props) => <Input {...props} name="date" type="date" min={dates.min} max={dates.max} />}
          </Field>
          <Field label={w["enquiries.guests"]} error={error("guests")}>
            {(props) => <Input {...props} name="guests" type="number" inputMode="numeric" min={1} max={999999} />}
          </Field>
        </>
      ) : null}
      <Field label={kind === "quote" ? w["enquiries.details"] : w["enquiries.message"]} error={error("message")} className="sm:col-span-2">
        {(props) => <TextArea {...props} name="message" rows={7} maxLength={2000} defaultValue={start} required />}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" disabled={sending}>
          {sending ? w["enquiries.sending"] : w["enquiries.send"]}
        </Button>
      </div>
    </Form>
  );
}

// import { NewsletterForm } from "tueely/newsletter/ui"
// One box and a button to join the newsletter: at the foot of every page,
// under a post, or anywhere a site wants it.
import { useId } from "react";
import { useFetcher } from "react-router";
import { BotTrap, Button, IconDone, useAnswer } from "../../ui/index.js";

/** From newsletterForm(site) in the page's loader. */
export interface NewsletterFormData {
  readonly action: string;
  readonly words: { readonly heading: string; readonly intro: string; readonly email: string; readonly join: string; readonly joining: string; readonly consent: string };
}

export interface NewsletterFormProps {
  readonly form: NewsletterFormData;
  /** The button's look: "ink" on a block of the brand colour. Default "primary". */
  readonly tone?: "primary" | "ink";
  readonly className?: string;
}

export function NewsletterForm({ form: { action, words }, tone = "primary", className }: NewsletterFormProps) {
  const id = useId();
  const fetcher = useFetcher<{ readonly ok: boolean; readonly message: string }>();
  const { data } = fetcher;
  const answer = useAnswer(data);
  if (data?.ok) {
    return (
      <p ref={answer} tabIndex={-1} className={`flex items-start gap-3 text-lg font-semibold leading-snug outline-none ${className ?? ""}`}>
        <IconDone className="mt-0.5 size-6 shrink-0" />
        {data.message}
      </p>
    );
  }
  return (
    <fetcher.Form ref={answer} method="post" action={action} className={`relative ${className ?? ""}`}>
      <BotTrap />
      <input type="hidden" name="inline" value="1" />
      <label htmlFor={id} className="sr-only">
        {words.email}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          name="email"
          type="email"
          required
          autoComplete="email"
          maxLength={160}
          placeholder={words.email}
          aria-describedby={`${id}-note`}
          aria-invalid={data && !data.ok ? true : undefined}
          className="h-13 min-w-0 shrink-0 rounded-[min(var(--radius-control),0.875rem)] border border-current/35 bg-transparent px-4 text-base outline-none placeholder:text-current placeholder:opacity-75 focus:border-current in-[.tone-brand]:border-current in-[.tone-brand]:placeholder:opacity-100 focus:ring-3 focus:ring-current/20 sm:flex-1 sm:shrink"
        />
        <Button size="lg" tone={tone} disabled={fetcher.state !== "idle"}>
          {fetcher.state === "idle" ? words.join : words.joining}
        </Button>
      </div>
      <p id={`${id}-note`} className="mt-2.5 text-sm leading-snug opacity-75 in-[.tone-brand]:opacity-100">
        {data && !data.ok ? <span className="font-semibold">{data.message}</span> : words.consent}
      </p>
    </fetcher.Form>
  );
}

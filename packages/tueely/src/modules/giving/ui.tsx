// import { GivingPicker, Goals, WayList } from "tueely/giving/ui"
// Asking for support: an amount and where to give it, what it's for with how
// much has come in, and the ways that aren't a payment page.
import { useId, useState, type ReactNode } from "react";
import { buttonClass, CopyButton, EmailText, fitEmail, IconBank, IconBanknote, IconCreditCard, IconFileText, IconHandHeart, Markdown, Photo, SiteLink, type IconComponent } from "../../ui/index.js";
import type { GivingView, GoalView, WayView } from "./server.js";

const WAY_ICONS: Readonly<Record<WayView["kind"], IconComponent>> = { link: IconCreditCard, transfer: IconBank, cheque: IconFileText, cash: IconBanknote, other: IconHandHeart };

/**
 * An amount, what it does, and the payment pages it can go to. The links are
 * in the page from the start, with the second amount chosen, so it works
 * before the page's script has loaded.
 */
export function GivingPicker({ giving, className }: { readonly giving: Pick<GivingView, "amounts" | "pay" | "words">; readonly className?: string }) {
  const { amounts, pay, words: w } = giving;
  const name = useId();
  const [chosen, setChosen] = useState<string | null>((amounts[1] ?? amounts[0])?.id ?? null);
  if (pay.length === 0) return null;
  const amount = amounts.find((entry) => entry.id === chosen) ?? null;
  const links = pay.map((way) => ({ id: way.id, way: way.title, ...(amount?.links[way.id] ?? way.pay!) }));
  const typed = amount ? links.filter((link) => link.isTyped) : [];
  return (
    <div className={className}>
      {amounts.length > 0 ? (
        <fieldset>
          <legend className="display-sm mb-5">{w.choose}</legend>
          <div className="flex flex-wrap gap-2.5">
            {[...amounts, null].map((entry) => (
              <label
                key={entry?.id ?? "other"}
                className={`relative grid min-h-16 cursor-pointer place-items-center rounded-control border-2 border-foreground/20 bg-card px-4 text-center transition-colors hover:border-foreground has-checked:border-ink has-checked:bg-ink has-checked:text-ink-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${entry ? "flex-[1_1_6.5rem]" : "flex-[2_1_10rem]"}`}
              >
                <input type="radio" name={name} checked={(entry?.id ?? null) === chosen} onChange={() => setChosen(entry?.id ?? null)} className="sr-only" />
                {entry ? <span className="type-number text-3xl leading-none">{entry.label}</span> : <span className="font-semibold">{w.other}</span>}
              </label>
            ))}
          </div>
          <p aria-live="polite" className="mt-6 min-h-[3.6em] max-w-lg text-xl font-semibold leading-snug">
            {amount ? amount.text : w.otherText}
          </p>
        </fieldset>
      ) : null}
      <div className={`flex flex-wrap gap-3 ${amounts.length > 0 ? "mt-2" : ""}`}>
        {links.map((link, index) => (
          <SiteLink key={link.id} href={link.href} className={`${buttonClass(index === 0 ? "primary" : "outline", "lg")} max-sm:w-full`}>
            {link.label}
          </SiteLink>
        ))}
      </div>
      <p className="mt-4 max-w-lg text-[0.9375rem] leading-relaxed text-muted-foreground">
        {typed.map((link) => `${w.typed.replace("{amount}", amount!.label).replace("{way}", link.way)} `)}
        {w.away}
      </p>
    </div>
  );
}

/** How far along it is. */
function GoalBar({ goal }: { readonly goal: GoalView }) {
  return (
    <div>
      {goal.percent === null ? null : (
        <div aria-hidden="true" className="h-3.5 overflow-hidden rounded-full bg-foreground/12">
          <div className="h-full min-w-3.5 rounded-full bg-primary" style={{ width: `${goal.percent}%` }} />
        </div>
      )}
      <p className="mt-3.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="type-number text-4xl leading-none">{goal.raised}</span>
        <span className="font-semibold">{goal.target}</span>
      </p>
      {goal.note ? <p className={`mt-1.5 ${goal.isReached ? "font-semibold text-success" : "text-muted-foreground"}`}>{goal.note}</p> : null}
    </div>
  );
}

/**
 * What it's being raised for. One goes across with its photo beside it; more
 * go side by side. `heading` takes the place of one's name, where the name is
 * the section's; `children` are the buttons, under it all.
 */
export function Goals({ goals, heading, className, children }: { readonly goals: readonly GoalView[]; readonly heading?: ReactNode; readonly className?: string; readonly children?: ReactNode }) {
  const [only] = goals;
  if (!only) return null;
  if (goals.length === 1) {
    return (
      <div className={`grid items-center gap-x-[clamp(2rem,6vw,6rem)] gap-y-8 ${only.photo ? "lg:grid-cols-2" : ""} ${className ?? ""}`}>
        {only.photo ? <Photo src={only.photo.src} alt={only.photo.alt} className="aspect-[4/3] rounded-photo" /> : null}
        <div className="max-w-2xl">
          {heading ?? <h3 className="display-md">{only.title}</h3>}
          {only.text ? <p className="mb-8 mt-4 whitespace-pre-line text-lg leading-relaxed text-muted-foreground">{only.text}</p> : <div className="h-6" />}
          <GoalBar goal={only} />
          {children}
        </div>
      </div>
    );
  }
  const pictured = goals.some((goal) => goal.photo);
  return (
    <div className={className}>
      {/* The rows are the whole grid's, so the space between two rows of goals is under each goal. */}
      <ul className={`-mb-14 grid gap-x-8 sm:grid-cols-2 ${goals.length % 2 === 0 && goals.length < 5 ? "" : "lg:grid-cols-3"}`}>
        {goals.map((goal) => (
          <li key={goal.id} className={`grid content-start grid-rows-subgrid pb-14 ${pictured ? "row-span-4" : "row-span-3 border-t-2 border-foreground pt-5"}`}>
            {pictured ? <Photo src={goal.photo?.src} alt={goal.photo?.alt ?? ""} name={goal.title} cover className="mb-5 aspect-[4/3] rounded-photo" /> : null}
            <h3 className="text-2xl font-bold leading-snug">{goal.title}</h3>
            <p className="mb-6 mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">{goal.text}</p>
            <GoalBar goal={goal} />
          </li>
        ))}
      </ul>
      {children ? <div className="mt-10">{children}</div> : null}
    </div>
  );
}

/** Payment pages, bank transfers, cheques, cash and the rest: the button to each, or what someone needs to copy. */
export function WayList({ ways, words: w, className }: { readonly ways: readonly WayView[]; readonly words: Pick<GivingView["words"], "copy" | "copied" | "away">; readonly className?: string }) {
  if (ways.length === 0) return null;
  return (
    <ul className={`grid gap-x-10 gap-y-12 ${ways.length > 1 ? "md:grid-cols-2" : "max-w-xl"} ${ways.length % 3 === 0 ? "xl:grid-cols-3" : ""} ${className ?? ""}`}>
      {ways.map((way) => {
        const Icon = WAY_ICONS[way.kind];
        return (
          <li key={way.id} className="border-t-2 border-foreground pt-5">
            <h3 className="flex items-center gap-3 text-xl font-bold leading-snug">
              <Icon className="size-6 shrink-0" />
              {way.title}
            </h3>
            {way.text ? <Markdown text={way.text} className="mt-2 max-w-lg text-base! text-muted-foreground" /> : null}
            {way.details.length > 0 ? (
              <dl className="mt-4">
                {way.details.map((detail) => (
                  <CopyLine key={detail.label + detail.value} {...detail} copy={w.copy} copied={w.copied} />
                ))}
              </dl>
            ) : null}
            {way.pay ? (
              <>
                <SiteLink href={way.pay.href} className={`${buttonClass("primary", "lg")} mt-5`}>
                  {way.pay.label}
                </SiteLink>
                <p className="mt-3 max-w-sm text-[0.9375rem] leading-relaxed text-muted-foreground">{w.away}</p>
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function CopyLine({ label, value, copy, copied }: { readonly label: string; readonly value: string; readonly copy: string; readonly copied: string }) {
  return (
    <div className="relative flex items-center justify-between gap-4 border-t border-border py-3">
      <div className="min-w-0 flex-1 [container-type:inline-size]">
        {label ? <dt className="text-sm text-muted-foreground">{label}</dt> : null}
        <dd className="whitespace-pre-line font-semibold leading-snug wrap-anywhere" style={fitEmail(value)}>
          <EmailText>{value}</EmailText>
        </dd>
      </div>
      <CopyButton text={value} label={copy} done={copied} name={`${copy}: ${label || value}`} tone="ghost" className="-mr-2" />
    </div>
  );
}

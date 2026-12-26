// A few things to choose one of, as buttons that stay pressed: a time, a
// day, how to pay. Radio buttons underneath, so the keyboard, screen
// readers and forms treat them as what they are.
import type { ComponentProps, ReactNode } from "react";

const box =
  "relative cursor-pointer border border-border bg-card transition-colors hover:border-muted-foreground/60 " +
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring " +
  "has-disabled:cursor-not-allowed has-disabled:opacity-45 has-disabled:hover:border-border";
const radio = "absolute inset-0 size-full cursor-pointer appearance-none rounded-[inherit] outline-none disabled:cursor-not-allowed";

export interface ChoiceProps extends Omit<ComponentProps<"input">, "type"> {
  readonly children: ReactNode;
  /** A checkbox when more than one can be chosen. Default "radio". */
  readonly type?: "radio" | "checkbox";
  /** Read out in place of what's in it. */
  readonly label?: string;
}

/** A short choice: "7:30 p.m.", "4". */
export function Choice({ children, label, className, type = "radio", ...input }: ChoiceProps) {
  return (
    <label
      className={`${box} inline-flex min-h-11 items-center justify-center rounded-[min(var(--radius-control),0.875rem)] px-4 text-center text-[0.9375rem] font-semibold has-checked:border-ink has-checked:bg-ink has-checked:text-ink-foreground ${className ?? ""}`}
    >
      <input type={type} {...(label ? { "aria-label": label } : {})} {...input} className={radio} />
      {children}
    </label>
  );
}

export interface ChoiceCardProps extends Omit<ComponentProps<"input">, "type" | "title"> {
  readonly title: ReactNode;
  readonly detail?: ReactNode;
  /** On the right: a price. */
  readonly aside?: ReactNode;
  readonly icon?: ReactNode;
  /** A checkbox when more than one can be chosen. Default "radio". */
  readonly type?: "radio" | "checkbox";
}

/** A choice that needs a line of explanation: pickup or delivery, a service with its price. */
export function ChoiceCard({ title, detail, aside, icon, className, type = "radio", ...input }: ChoiceCardProps) {
  return (
    <label
      className={`${box} group flex items-start gap-3.5 rounded-[min(var(--radius-card),1rem)] p-4 has-checked:border-ink has-checked:shadow-[inset_0_0_0_1px] has-checked:shadow-ink ${className ?? ""}`}
    >
      <input type={type} {...input} className={radio} />
      <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center border-2 border-muted-foreground/50 group-has-checked:border-ink group-has-checked:bg-ink ${type === "radio" ? "rounded-full" : "rounded-[0.3125rem]"}`}>
        <span className={`size-2 scale-0 bg-ink-foreground transition-transform group-has-checked:scale-100 ${type === "radio" ? "rounded-full" : "rounded-[0.125rem]"}`} />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-semibold leading-snug">{title}</span>
        {detail ? <span className="text-sm leading-snug text-muted-foreground">{detail}</span> : null}
      </span>
      {aside ? <span className="type-figures shrink-0 font-semibold">{aside}</span> : null}
      {icon ? <span className="shrink-0 text-muted-foreground group-has-checked:text-foreground">{icon}</span> : null}
    </label>
  );
}

export interface ChoiceGroupProps {
  readonly legend: ReactNode;
  readonly hint?: ReactNode;
  readonly error?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** A question on a public form, with what can be chosen under it. */
export function ChoiceGroup({ legend, hint, error, children, className }: ChoiceGroupProps) {
  return (
    <fieldset className={`min-w-0 ${className ?? ""}`}>
      <legend className="mb-1 text-lg font-bold">{legend}</legend>
      {hint ? <p className="mb-3 text-[0.9375rem] text-muted-foreground">{hint}</p> : <div className="mb-3" />}
      {children}
      {error ? (
        <p role="alert" className="mt-2.5 text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

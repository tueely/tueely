// Form parts for the admin, checkout and booking pages, styled with the theme tokens.
import type { ButtonHTMLAttributes, ComponentProps, InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";

const control =
  "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-sm outline-none transition-colors " +
  "placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 " +
  "aria-invalid:border-danger";

export interface FieldProps {
  readonly label: ReactNode;
  /** A line under the box that explains more. */
  readonly hint?: ReactNode;
  /** What's wrong with what was typed. Marks the field and is read out. */
  readonly error?: ReactNode;
  readonly className?: string;
  /** The control. Given the ids it needs: `{(ids) => <Input {...ids} name="email" />}`. */
  readonly children: (ids: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}

/** A label, a control, and a hint or an error under it, linked so screen readers say them together. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children({ id, ...(described ? { "aria-describedby": described } : {}), ...(error ? { "aria-invalid": true as const } : {}) })}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A text box. Takes a ref, for focusing it. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={`${control} ${className ?? ""}`} />;
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={4} {...props} className={`${control} ${className ?? ""}`} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select {...props} className={`${control} ${className ?? ""}`}>
      {children}
    </select>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
}

/** A checkbox with its label beside it. */
export function Checkbox({ label, hint, className, ...props }: CheckboxProps) {
  return (
    <label className={`flex items-start gap-3 text-sm text-foreground ${className ?? ""}`}>
      <input type="checkbox" {...props} className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]" />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export type ButtonTone = "primary" | "secondary" | "danger" | "ghost";

/** The classes of a button, for a link that looks like one. */
export function buttonClass(tone: ButtonTone = "primary", size: "sm" | "md" | "lg" = "md"): string {
  const tones: Record<ButtonTone, string> = {
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "border border-border bg-card text-foreground hover:border-primary",
    danger: "bg-danger text-danger-foreground hover:opacity-90",
    ghost: "text-foreground hover:bg-muted",
  };
  const sizes = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2 text-sm", lg: "px-6 py-3 text-base" };
  return (
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50 " +
    `${tones[tone]} ${sizes[size]}`
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly tone?: ButtonTone;
  readonly size?: "sm" | "md" | "lg";
}

export function Button({ tone = "primary", size = "md", className, type = "submit", ...props }: ButtonProps) {
  return <button type={type} {...props} className={`${buttonClass(tone, size)} ${className ?? ""}`} />;
}

/**
 * A field people never see and bots fill in, for public forms. The server
 * checks it with isBot(form) and quietly drops what a bot sent.
 */
export function BotTrap() {
  return (
    <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}

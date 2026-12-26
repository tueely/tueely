// Form parts for the admin, checkout and booking pages, styled with the theme tokens.
import type { ButtonHTMLAttributes, ComponentProps, InputHTMLAttributes, ReactNode, Ref } from "react";
import { useId } from "react";

// Boxes to type in are never fully round, even when buttons are: a tall one would look like a pill.
// They're white with dark letters on every block, the brand's and the dark one too.
const control =
  "on-card w-full rounded-[min(var(--radius-control),0.875rem)] border border-border px-3.5 text-base outline-none transition-colors sm:text-[0.9375rem] " +
  "placeholder:text-muted-foreground/70 hover:border-muted-foreground/50 focus:border-ring focus:ring-3 focus:ring-ring/20 disabled:opacity-60 " +
  "aria-invalid:border-danger aria-invalid:focus:ring-danger/20";

export interface FieldProps {
  readonly label: ReactNode;
  /** A line under the box that explains more. */
  readonly hint?: ReactNode;
  /** What's wrong with what was typed. Marks the field and is read out. */
  readonly error?: ReactNode;
  /** Puts the control at the end of the label's line, for something short such as a number. */
  readonly beside?: boolean;
  readonly className?: string;
  /** The control. Given the ids it needs: `{(ids) => <Input {...ids} name="email" />}`. */
  readonly children: (ids: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}

/** A label, a control, and a hint or an error under it, linked so screen readers say them together. */
export function Field({ label, hint, error, beside = false, className, children }: FieldProps) {
  const id = useId();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  const name = (
    <label htmlFor={id} className="text-sm font-semibold text-foreground">
      {label}
    </label>
  );
  const control = children({ id, ...(described ? { "aria-describedby": described } : {}), ...(error ? { "aria-invalid": true as const } : {}) });
  const notes = (
    <>
      {hint ? (
        <p id={`${id}-hint`} className="text-[0.8125rem] leading-snug text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-[0.8125rem] font-semibold leading-snug text-danger">
          {error}
        </p>
      ) : null}
    </>
  );
  if (beside) {
    return (
      <div className={`flex items-center justify-between gap-6 ${className ?? ""}`}>
        <div className="flex min-w-0 flex-col gap-0.5">
          {name}
          {notes}
        </div>
        <div className="shrink-0">{control}</div>
      </div>
    );
  }
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className ?? ""}`}>
      {name}
      {control}
      {notes}
    </div>
  );
}

/** A text box. Takes a ref, for focusing it. */
export function Input({ className, type, ...props }: ComponentProps<"input">) {
  const file = "py-1.5 file:mr-3 file:rounded-[min(var(--radius-control),0.625rem)] file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-foreground";
  return <input type={type} {...props} className={`${control} h-11 ${type === "file" ? file : ""} ${className ?? ""}`} />;
}

/** Where someone attaches a document, or a photo of one. Its form needs `encType="multipart/form-data"`. */
export function AttachmentInput(props: Omit<ComponentProps<"input">, "type" | "accept">) {
  return <Input {...props} type="file" accept=".pdf,.doc,.docx,.odt,image/jpeg,image/png,image/webp,image/heic" />;
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={4} {...props} className={`${control} py-2.5 leading-relaxed ${className ?? ""}`} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select {...props} className={`${control} select-arrow h-11 pr-9! ${className ?? ""}`}>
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
    <label className={`tap-box flex items-start gap-3 text-sm text-foreground ${className ?? ""}`}>
      <input type="checkbox" {...props} className="mt-0.5 size-4.5 shrink-0 accent-[var(--color-link)]" />
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{label}</span>
        {hint ? <span className="text-[0.8125rem] leading-snug text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

/** A switch with its label before it, for something that's on or off. */
export function Switch({ label, hint, className, ...props }: CheckboxProps) {
  return (
    <label className={`flex items-start justify-between gap-6 text-sm text-foreground ${className ?? ""}`}>
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{label}</span>
        {hint ? <span className="text-[0.8125rem] leading-snug text-muted-foreground">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" {...props} className="switch-box" />
    </label>
  );
}

/**
 *   primary    the one thing to do here, in the brand colour;
 *   reverse    the same, on the sign at the top of the site: its two colours the other way round.
 *              In a section with a tone-… of its own, "primary" does this by itself;
 *   ink        the same in the dark colour, where the brand's is too quiet, such as on a pale wash of it;
 *   secondary  something else to do here;
 *   outline    the same, on a block of colour: takes the colour of the text around it;
 *   ghost      quiet, for toolbars and rows, in the colour of the text around it;
 *   danger     something that can't be undone.
 */
export type ButtonTone = "primary" | "reverse" | "secondary" | "danger" | "ghost" | "ink" | "outline";

/** The classes of a button, for a link that looks like one. */
export function buttonClass(tone: ButtonTone = "primary", size: "sm" | "md" | "lg" = "md"): string {
  const tones: Record<ButtonTone, string> = {
    primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
    reverse: "bg-(--page-sign-foreground) text-(--page-sign) hover:bg-(--page-sign-foreground)/88",
    ink: "bg-ink text-ink-foreground hover:bg-ink/88",
    secondary: "border border-border bg-card text-foreground hover:border-muted-foreground/50 hover:bg-muted",
    outline: "border border-current bg-transparent hover:bg-current/8",
    danger: "border border-danger/40 bg-card text-danger hover:border-danger hover:bg-danger hover:text-danger-foreground",
    ghost: "hover:bg-current/8",
  };
  const sizes = { sm: "min-h-9 px-3.5 text-[0.8125rem]", md: "min-h-11 px-5 text-sm", lg: "min-h-13 px-7 text-base" };
  return (
    "type-label inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control text-center transition-colors " +
    "active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 " +
    `${tones[tone]} ${sizes[size]}`
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly ref?: Ref<HTMLButtonElement>;
  readonly tone?: ButtonTone;
  readonly size?: "sm" | "md" | "lg";
}

export function Button({ tone = "primary", size = "md", className, type = "submit", ...props }: ButtonProps) {
  return <button type={type} {...props} className={`${buttonClass(tone, size)} ${className ?? ""}`} />;
}

/** A square button with only an icon in it. Always give it an aria-label. */
export function IconButton({ tone = "ghost", className, type = "button", ...props }: Omit<ButtonProps, "size"> & { readonly "aria-label": string }) {
  return <button type={type} {...props} className={`${buttonClass(tone, "md")} aspect-square px-0! ${className ?? ""}`} />;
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

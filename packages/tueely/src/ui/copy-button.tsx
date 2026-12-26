// Copies something to paste elsewhere: an address, an email, a code.
import { useEffect, useState } from "react";
import { buttonClass, type ButtonTone } from "./form.js";
import { IconCheck, IconCopy } from "./icons.js";

export interface CopyButtonProps {
  readonly text: string;
  /** "Copy". */
  readonly label: string;
  /** In its place for a moment afterwards: "Copied". */
  readonly done: string;
  /** Read out in place of the label, where several say the same: "Copy: Transit number". */
  readonly name?: string;
  readonly tone?: ButtonTone;
  readonly size?: "sm" | "md" | "lg";
  readonly onPress?: (() => void) | undefined;
  /** When the browser won't let the page copy. */
  readonly onRefused?: () => void;
  readonly className?: string;
}

export function CopyButton({ text, label, done, name, tone = "secondary", size = "sm", onPress, onRefused, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    onPress?.();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      onRefused?.();
    }
  };
  return (
    <>
      <button type="button" aria-label={name} onClick={() => void copy()} className={`${buttonClass(tone, size)} shrink-0 ${className ?? ""}`}>
        {copied ? <IconCheck className="size-[1.25em] text-success" /> : <IconCopy className="size-[1.25em]" />}
        {copied ? done : label}
      </button>
      {/* Beside it: a browser leaves an announcement out of a button's name. */}
      <span role="status" className="sr-only">
        {copied ? done : ""}
      </span>
    </>
  );
}

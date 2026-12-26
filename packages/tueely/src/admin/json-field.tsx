// What an editor built, sent along with the form around it as JSON.
import { useEffect, useRef } from "react";

export interface JsonFieldProps {
  readonly name: string;
  readonly value: unknown;
  /** The id of the form it belongs to, when it's on another part of the page. */
  readonly form?: string;
}

/** A hidden field that tells the page when it changes, as one someone types in does. The action reads it with JSON.parse, and checks everything in it. */
export function JsonField({ name, value, form }: JsonFieldProps) {
  const box = useRef<HTMLInputElement>(null);
  const text = JSON.stringify(value);
  const told = useRef(text);
  useEffect(() => {
    if (told.current === text) return;
    told.current = text;
    box.current?.dispatchEvent(new Event("input", { bubbles: true }));
  }, [text]);
  return <input ref={box} type="hidden" name={name} value={text} {...(form ? { form } : {})} />;
}

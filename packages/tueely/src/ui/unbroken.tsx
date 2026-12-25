// Emails and phone numbers in narrow places. A browser breaks an address
// wherever the line ends, "someone@example." over "com", and a number at its
// hyphen. These keep them readable.
import { Fragment, type ReactNode } from "react";

/** An email address that goes on to the next line at its "@", if it has to. Its parent needs `wrap-anywhere`, for the ones that are too long even then. */
export function EmailText({ children }: { readonly children: string }) {
  const at = children.lastIndexOf("@");
  if (at < 1) return children;
  return (
    <>
      {children.slice(0, at)}
      <wbr />
      {children.slice(at)}
    </>
  );
}

/** Seven digits or more with the marks that go between them: "(555) 555-0123", "+44 20 7946 0958". */
const NUMBER = /(\+?\(?\d(?:[\s().-]{0,2}\d){6,14})/;

/** A text whose phone numbers stay on one line. */
export function keepNumbers(text: string): ReactNode {
  const parts = text.split(NUMBER);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

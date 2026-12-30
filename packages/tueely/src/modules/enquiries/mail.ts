// The emails about a message from the website: to the business, and back to
// whoever wrote it.
import { formatDate, formatPhone, localeRegion } from "../../core/index.js";
import { sendMail, type TueelyServerContext } from "../../server/index.js";
import type { Enquiry } from "./server.js";

export function mailAboutEnquiry(tueely: TueelyServerContext, enquiry: Enquiry): void {
  const { site } = tueely;
  const { name, email, phone, eventDate, guests, message, kind } = enquiry;
  sendMail(tueely, "enquiries.received", {
    subject: `enquiries.mail.subject.${kind}`,
    values: { name },
    replyTo: email,
    rows: [
      { label: site.t("core.phone"), value: phone && formatPhone(phone, localeRegion(site.site.locale)) },
      { label: site.t("core.email"), value: email },
      { label: site.t("enquiries.mail.date"), value: eventDate && formatDate(eventDate, site.site.locale) },
      { label: site.t("enquiries.mail.guests"), value: guests === null ? null : String(guests) },
    ],
    quote: message,
    href: site.admin ? site.href("enquiries.inbox") : undefined,
  });
  if (email) sendMail(tueely, "enquiries.reply", { to: email, name });
}

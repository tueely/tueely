// The emails about a booking: to the business when someone asks for one, and
// to them when they've asked and when it's been answered.
import { formatPhone, localeRegion } from "../../core/index.js";
import { sendMail, type TueelyServerContext } from "../../server/index.js";
import { bookingWhen, partyText, type Booking } from "./server.js";

/** What's booked, for either side to check. */
function facts({ site }: TueelyServerContext, booking: Booking) {
  return [
    { label: site.t("bookings.mail.when"), value: bookingWhen(site, booking) },
    { label: site.t("bookings.mail.service"), value: booking.service },
    { label: site.t("bookings.mail.party"), value: booking.partySize > 1 || !booking.service ? partyText(site, booking.partySize) : null },
  ];
}

/** Someone asked for a booking on the website. */
export function mailAboutRequest(tueely: TueelyServerContext, booking: Booking): void {
  const { site } = tueely;
  const { name, email, phone, notes } = booking;
  sendMail(tueely, "bookings.received", {
    values: { name, when: bookingWhen(site, booking) },
    replyTo: email,
    rows: [...facts(tueely, booking), { label: site.t("core.phone"), value: phone && formatPhone(phone, localeRegion(site.site.locale)) }, { label: site.t("core.email"), value: email }],
    quote: notes,
    href: site.admin ? site.href("bookings.inbox") : undefined,
  });
  if (email) sendMail(tueely, "bookings.reply", { to: email, name, rows: facts(tueely, booking) });
}

/** Staff answered a request: only a yes or a no is worth an email. */
export function mailAnswer(tueely: TueelyServerContext, booking: Booking, status: string): void {
  if (!booking.email || (status !== "confirmed" && status !== "declined")) return;
  sendMail(tueely, `bookings.${status}`, { to: booking.email, name: booking.name, values: { when: bookingWhen(tueely.site, booking) }, rows: facts(tueely, booking) });
}

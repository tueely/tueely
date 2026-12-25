// The emails about a sign-up for an event: to the business, and to the guest
// with when and where it is.
import { formatPhone, localeRegion } from "../../core/index.js";
import { sendMail, type TueelyServerContext } from "../../server/index.js";
import { eventCard, eventParty, eventPlace, type BusinessEvent } from "./server.js";

export function mailAboutSignup(tueely: TueelyServerContext, event: BusinessEvent, guest: { readonly name: string; readonly email: string; readonly phone: string; readonly party: number; readonly notes: string }): void {
  const { site } = tueely;
  const { day, time } = eventCard(site, event);
  const facts = [
    { label: site.t("events.when"), value: `${day}, ${time}` },
    { label: site.t("events.where"), value: eventPlace(site, event) },
    { label: site.t("events.mail.party"), value: eventParty(site, guest.party) },
  ];
  sendMail(tueely, "events.received", {
    values: { name: guest.name, event: event.title },
    replyTo: guest.email,
    rows: [...facts, { label: site.t("core.email"), value: guest.email }, { label: site.t("core.phone"), value: guest.phone && formatPhone(guest.phone, localeRegion(site.site.locale)) }],
    quote: guest.notes,
    href: site.admin ? site.href("events.adminGuests", { id: event.id }) : undefined,
  });
  sendMail(tueely, "events.reply", { to: guest.email, name: guest.name, values: { event: event.title }, rows: facts, href: site.href("events.event", { event: event.slug }) });
}

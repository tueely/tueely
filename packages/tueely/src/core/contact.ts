/**
 * How to reach a business: address, phone, email, map. A site writes them
 * in its config under site.contact; the header, footer, a contact page and
 * search engines all read them from there.
 */
import type { Translate } from "./vocabulary.js";

export interface Address {
  /** "12 Example Street" */
  readonly street: string;
  /** "Toronto" */
  readonly city: string;
  /** Province, state or region: "ON" */
  readonly region?: string;
  /** "M5V 2T6" */
  readonly postalCode?: string;
  /** Two-letter country code: "CA". Not shown on the site; search engines use it. */
  readonly country?: string;
}

export interface ContactInfo {
  /** As people should dial it, with the country code: "+1 416 555 0123". */
  readonly phone?: string;
  readonly email?: string;
  readonly address?: Address;
  /** A link to the business on a map. Default: a Google Maps search for the address. */
  readonly mapUrl?: string;
}

/** Contact details in words, ready to show. Each part is null when the site doesn't have it. */
export interface ContactView {
  /** "Contact" */
  readonly title: string;
  readonly address: { readonly label: string; readonly text: string; readonly mapUrl: string; readonly directions: string } | null;
  readonly phone: { readonly label: string; readonly text: string; readonly href: string } | null;
  readonly email: { readonly label: string; readonly text: string; readonly href: string } | null;
}

/** The address on one line, as people write it in Canada and the US: "12 Example Street, Toronto, ON M5V 2T6". */
export function formatAddress(address: Address): string {
  const regionLine = [address.region, address.postalCode].filter(Boolean).join(" ");
  return [address.street, address.city, regionLine].filter(Boolean).join(", ");
}

/** A Google Maps search for the address, which opens the Maps app on phones. */
export function mapSearchUrl(address: Address | string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(typeof address === "string" ? address : formatAddress(address))}`;
}

/** A link that dials the number: "+1 (416) 555-0123" gives "tel:+14165550123". */
export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Contact details in the site's words, or null when the config has none. */
export function describeContact(contact: ContactInfo | undefined, t: Translate): ContactView | null {
  if (!contact || (!contact.address && !contact.phone && !contact.email)) return null;
  const { address, phone, email } = contact;
  return {
    title: t("core.contact"),
    address: address
      ? {
          label: t("core.address"),
          text: formatAddress(address),
          mapUrl: contact.mapUrl ?? mapSearchUrl(address),
          directions: t("core.directions"),
        }
      : null,
    phone: phone ? { label: t("core.phone"), text: phone, href: phoneHref(phone) } : null,
    email: email ? { label: t("core.email"), text: email, href: `mailto:${email}` } : null,
  };
}

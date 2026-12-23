/**
 * The business's own details, as the owner changes them in the admin: its
 * name, a line about it, how to reach it, and where else it is online.
 * They're stored in the setting "core.business" and win over the site
 * config's, everywhere those are used: the header, search engines, orders.
 */
import type { SiteInfo } from "./config.js";
import type { Address, ContactInfo } from "./contact.js";

/** Somewhere else the business is: Instagram, a delivery app. */
export interface SocialLink {
  readonly label: string;
  readonly href: string;
}

/** What the owner saved. A part left out stays as the config has it; an empty one is taken off the site. */
export interface BusinessDetails {
  readonly name?: string;
  readonly tagline?: string;
  readonly description?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: Address | null;
  readonly links?: readonly SocialLink[];
}

const LIMITS = { name: 80, tagline: 120, description: 400, phone: 40, email: 254 } as const;

/** Reads the stored details, keeping only what makes sense. */
export function readBusiness(value: unknown): BusinessDetails {
  if (typeof value !== "object" || value === null) return {};
  const stored = value as Record<string, unknown>;
  const details: Record<string, unknown> = {};
  for (const [key, limit] of Object.entries(LIMITS)) {
    const text = stored[key];
    // A business always has a name.
    if (typeof text === "string" && (key !== "name" || text.trim())) details[key] = text.trim().slice(0, limit);
  }
  if (stored.address === null) details.address = null;
  else if (typeof stored.address === "object") {
    const address = stored.address as Record<string, unknown>;
    const part = (key: string) => (typeof address[key] === "string" ? (address[key] as string).trim().slice(0, 120) : "");
    if (part("street") && part("city")) {
      details.address = {
        street: part("street"),
        city: part("city"),
        ...(part("region") ? { region: part("region") } : {}),
        ...(part("postalCode") ? { postalCode: part("postalCode") } : {}),
        ...(/^[A-Za-z]{2}$/.test(part("country")) ? { country: part("country").toUpperCase() } : {}),
      } satisfies Address;
    }
  }
  if (Array.isArray(stored.links)) {
    details.links = stored.links
      .filter((link): link is SocialLink => typeof link?.label === "string" && link.label.trim() !== "" && typeof link?.href === "string" && /^https:\/\/[^\s"'<>]+$/.test(link.href))
      .slice(0, 8)
      .map((link) => ({ label: link.label.trim().slice(0, 40), href: link.href }));
  }
  return details as BusinessDetails;
}

/** The site's details with the owner's changes. The same object when there are none. */
export function withBusiness(site: SiteInfo, details: BusinessDetails): SiteInfo {
  if (Object.keys(details).length === 0) return site;
  const changed: { -readonly [Key in keyof SiteInfo]: SiteInfo[Key] } = { ...site };
  if (details.name) changed.name = details.name;
  for (const key of ["tagline", "description"] as const) {
    if (details[key] === undefined) continue;
    if (details[key]) changed[key] = details[key];
    else delete changed[key];
  }
  if (details.links) changed.links = details.links;

  const contact: { -readonly [Key in keyof ContactInfo]: ContactInfo[Key] } = { ...site.contact };
  for (const key of ["phone", "email"] as const) {
    if (details[key] === undefined) continue;
    if (details[key]) contact[key] = details[key];
    else delete contact[key];
  }
  if (details.address === null) {
    delete contact.address;
    delete contact.mapUrl;
  } else if (details.address) {
    // The config's map link is for the config's address.
    if (JSON.stringify(details.address) !== JSON.stringify(site.contact?.address)) delete contact.mapUrl;
    contact.address = details.address;
  }
  if (Object.keys(contact).length > 0) changed.contact = contact;
  else delete changed.contact;
  return changed;
}

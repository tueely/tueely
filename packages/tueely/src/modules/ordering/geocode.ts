// Delivery addresses: find one on the map, measure how far it is from the
// business, and say whether it's inside the delivery radius.
//
// Uses OpenStreetMap's Nominatim by default: free, no key, fair use only.
// With a GOOGLE_MAPS_API_KEY secret it uses Google's Geocoding API instead.
// Each address is looked up once and kept for 60 days.
import type { TueelyServerContext } from "../../server/index.js";
import type { OrderingConfig } from "./config.js";
import { distanceKm } from "./pricing.js";

export interface Place {
  readonly lat: number;
  readonly lng: number;
  /** The address as the map service writes it. */
  readonly label: string;
}

export type DeliveryQuote =
  | { readonly ok: true; readonly address: string; readonly label: string; readonly lat: number; readonly lng: number; readonly distanceKm: number }
  | { readonly ok: false; readonly problem: "unavailable" | "invalid" | "notFound" | "lookupFailed" | "outside"; readonly distanceKm?: number };

const KEEP_DAYS = 60;

/** One space between words, at most 200 characters. */
export function normalizeAddress(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 200);
}

/** Adds the business's city when the customer typed only a street, so "12 King St" finds the right one. */
export function withCity(address: string, near: { readonly city?: string; readonly region?: string } | undefined): string {
  if (!near?.city) return address;
  const lower = address.toLowerCase();
  if (lower.includes(near.city.toLowerCase())) return address;
  return [address, near.city, near.region].filter(Boolean).join(", ");
}

async function nominatim(query: string, near: { lat: number; lng: number }, country: string | undefined, userAgent: string): Promise<Place | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "1",
    addressdetails: "0",
    ...(country ? { countrycodes: country.toLowerCase() } : {}),
    // Prefers places near the business without ruling others out.
    viewbox: `${near.lng - 0.3},${near.lat + 0.2},${near.lng + 0.3},${near.lat - 0.2}`,
  }).toString();
  const response = await fetch(url, { headers: { "User-Agent": userAgent, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const results = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  const first = results[0];
  if (!first) return null;
  return { lat: Number(first.lat), lng: Number(first.lon), label: first.display_name.split(",").slice(0, 4).join(",").trim() };
}

async function google(query: string, country: string | undefined, key: string): Promise<Place | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.search = new URLSearchParams({ address: query, key, ...(country ? { components: `country:${country}` } : {}) }).toString();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Google geocoding ${response.status}`);
  const body = (await response.json()) as { status: string; results: Array<{ formatted_address: string; geometry: { location: { lat: number; lng: number } } }> };
  const first = body.results[0];
  if (body.status !== "OK" || !first) return null;
  return { lat: first.geometry.location.lat, lng: first.geometry.location.lng, label: first.formatted_address };
}

/** Where an address is, or null when it can't be found. Throws when the map service can't be reached. */
export async function geocode(tueely: TueelyServerContext, address: string, near: { lat: number; lng: number }, origin: string): Promise<Place | null> {
  const { db, site, env } = tueely;
  const contact = site.site.contact?.address;
  const query = withCity(normalizeAddress(address), contact);
  const key = query.toLowerCase();
  const since = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  const cached = await db
    .prepare("SELECT latitude, longitude, label FROM ordering_geocode_cache WHERE query = ? AND created_at > ?")
    .bind(key, since)
    .first<{ latitude: number | null; longitude: number | null; label: string | null }>();
  if (cached) return cached.latitude !== null && cached.longitude !== null ? { lat: cached.latitude, lng: cached.longitude, label: cached.label ?? query } : null;

  const googleKey = typeof env.GOOGLE_MAPS_API_KEY === "string" && env.GOOGLE_MAPS_API_KEY ? env.GOOGLE_MAPS_API_KEY : null;
  const userAgent = typeof env.GEOCODER_USER_AGENT === "string" && env.GEOCODER_USER_AGENT ? env.GEOCODER_USER_AGENT : `tueely (+${origin})`;
  const place = googleKey ? await google(query, contact?.country, googleKey) : await nominatim(query, near, contact?.country, userAgent);
  await db
    .prepare(
      "INSERT INTO ordering_geocode_cache (query, latitude, longitude, label, created_at) VALUES (?, ?, ?, ?, ?) " +
        "ON CONFLICT (query) DO UPDATE SET latitude = excluded.latitude, longitude = excluded.longitude, label = excluded.label, created_at = excluded.created_at",
    )
    .bind(key, place?.lat ?? null, place?.lng ?? null, place?.label ?? null, new Date().toISOString())
    .run();
  return place;
}

/** Whether the business delivers to an address, and how far it is. */
export async function quoteDelivery(tueely: TueelyServerContext, config: OrderingConfig, address: string, origin: string): Promise<DeliveryQuote> {
  if (!config.delivery || !config.store) return { ok: false, problem: "unavailable" };
  const query = normalizeAddress(address);
  if (query.length < 5) return { ok: false, problem: "invalid" };
  let place: Place | null;
  try {
    place = await geocode(tueely, query, config.store, origin);
  } catch (error) {
    console.error("Looking up a delivery address failed", error);
    return { ok: false, problem: "lookupFailed" };
  }
  if (!place) return { ok: false, problem: "notFound" };
  const km = distanceKm(config.store, place);
  if (km > config.deliveryRadiusKm) return { ok: false, problem: "outside", distanceKm: km };
  return { ok: true, address: query, label: place.label, lat: place.lat, lng: place.lng, distanceKm: km };
}

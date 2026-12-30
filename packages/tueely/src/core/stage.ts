/**
 * Every business has two sites: a test site, to try things on, and the real
 * one its customers use. They run the same code, each with its own address,
 * database and file storage. SITE_ENV in wrangler.jsonc says which one a
 * Worker is. See docs/DEV-AND-PROD.md in tueely/tueely.
 */
export type SiteEnv = "dev" | "prod";

/** A site that doesn't say is taken for the real one, so a forgotten line closes it rather than opens it. */
export function siteEnv(env: Readonly<Record<string, unknown>>): SiteEnv {
  return typeof env["SITE_ENV"] === "string" && env["SITE_ENV"].trim().toLowerCase() === "dev" ? "dev" : "prod";
}

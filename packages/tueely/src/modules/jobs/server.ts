// Jobs and the people who apply, from the database. Public, for a client's
// own pages: import from "tueely/jobs/server".
import { absoluteUrl, formatDate, isEmailAddress, isLocalDate, localDate, markdownText, normalizePhone, localeRegion, siteOrigin, type PicturePage, type ResolvedSite } from "../../core/index.js";
import { deleteFile, freeSlug, moveRow, newId, saveAttachment, type Database, type TueelyServerContext } from "../../server/index.js";

export type JobKind = "full" | "part" | "casual" | "season" | "trainee";
export const JOB_KINDS: readonly JobKind[] = ["full", "part", "casual", "season", "trainee"];
export type JobStatus = "draft" | "open" | "closed";

export interface Job {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly team: string;
  readonly summary: string;
  readonly body: string;
  readonly kind: JobKind;
  readonly pay: string;
  readonly hours: string;
  readonly place: string;
  readonly closesOn: string | null;
  readonly status: JobStatus;
  readonly createdAt: string;
  /** How many people applied. */
  readonly applied: number;
}

const COLUMNS = `id, slug, title, team, summary, body, kind, pay, hours, place, closes_on AS closesOn, status, created_at AS createdAt,
  (SELECT COUNT(*) FROM jobs_applications WHERE opening_id = jobs_openings.id) AS applied`;

/** The jobs in the owner's order. `today` leaves out those that aren't open to apply for that day. */
export async function listJobs(db: Database, { openOn }: { readonly openOn?: string } = {}): Promise<Job[]> {
  const where = openOn ? "WHERE status = 'open' AND (closes_on IS NULL OR closes_on >= ?)" : "WHERE ? IS NOT NULL";
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM jobs_openings ${where} ORDER BY position, title`).bind(openOn ?? "").all<Job>();
  return results.map((row) => ({ ...row }));
}

export async function getJob(db: Database, by: { readonly id: string } | { readonly slug: string }): Promise<Job | null> {
  const [column, value] = "id" in by ? ["id", by.id] : ["slug", by.slug];
  return db.prepare(`SELECT ${COLUMNS} FROM jobs_openings WHERE ${column} = ?`).bind(value).first<Job>();
}

export function isOpen(site: ResolvedSite, job: Pick<Job, "status" | "closesOn">, now: number = Date.now()): boolean {
  return job.status === "open" && (job.closesOn === null || job.closesOn >= localDate(now, site.site.timezone));
}

/** The facts under a job's title: what kind, what it pays, the hours. */
export function jobFacts(site: ResolvedSite, job: Job): { readonly label: string; readonly text: string }[] {
  const { t } = site;
  return [
    { label: t("jobs.fact.kind"), text: t(`jobs.kind.${job.kind}`) },
    { label: t("jobs.fact.pay"), text: job.pay },
    { label: t("jobs.fact.hours"), text: job.hours },
    { label: t("jobs.fact.place"), text: job.place },
    { label: t("jobs.fact.closes"), text: job.closesOn ? formatDate(job.closesOn, site.site.locale) : "" },
  ].filter((fact) => fact.text);
}

/** What's on a picture of it: see core/picture.ts. */
export function jobPicture(site: ResolvedSite, job: Job): PicturePage {
  const facts = jobFacts(site, job).map(({ label, text }) => `- **${label}:** ${text}`);
  return { path: site.href("jobs.job", { job: job.slug }), list: site.href("jobs.index"), title: job.title, line: site.t("jobs.picture"), text: [job.summary, facts.join("\n"), job.body].filter(Boolean).join("\n\n") };
}

const SCHEMA_KIND: Record<JobKind, string> = { full: "FULL_TIME", part: "PART_TIME", casual: "PER_DIEM", season: "TEMPORARY", trainee: "INTERN" };

/** What search engines read to list the job. Null without an address, which they require. */
export function jobStructuredData(site: ResolvedSite, job: Job, requestUrl: string): Record<string, unknown> | null {
  const address = site.site.contact?.address;
  if (!address) return null;
  const origin = siteOrigin(site, requestUrl);
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: [job.summary, markdownText(job.body)].filter(Boolean).join("\n\n"),
    datePosted: job.createdAt.slice(0, 10),
    ...(job.closesOn ? { validThrough: `${job.closesOn}T23:59:59` } : {}),
    employmentType: SCHEMA_KIND[job.kind],
    hiringOrganization: { "@type": "Organization", name: site.site.name, sameAs: origin },
    jobLocation: {
      "@type": "Place",
      address: { "@type": "PostalAddress", streetAddress: address.street, addressLocality: address.city, ...(address.region ? { addressRegion: address.region } : {}), ...(address.postalCode ? { postalCode: address.postalCode } : {}), addressCountry: address.country },
    },
    url: absoluteUrl(origin, site.href("jobs.job", { job: job.slug })),
    directApply: true,
  };
}

export type JobInput = Omit<Job, "id" | "slug" | "status" | "createdAt" | "applied">;
export type SavedJob = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly problem: "title" | "date" };

/** Adds a job as a draft, or changes one. Its address follows the title until it's first opened. */
export async function saveJob(db: Database, id: string | null, input: JobInput): Promise<SavedJob> {
  const title = input.title.trim();
  if (!title) return { ok: false, problem: "title" };
  if (input.closesOn && !isLocalDate(input.closesOn)) return { ok: false, problem: "date" };
  const values = [title, input.team, input.summary, input.body, input.kind, input.pay, input.hours, input.place, input.closesOn || null];
  const before = id ? await getJob(db, { id }) : null;
  const slug = before && before.status !== "draft" ? before.slug : await freeSlug(db, "jobs_openings", title, { id, otherwise: "job", taken: ["applications"] });
  if (id) {
    await db
      .prepare("UPDATE jobs_openings SET title = ?, team = ?, summary = ?, body = ?, kind = ?, pay = ?, hours = ?, place = ?, closes_on = ?, slug = ?, updated_at = ? WHERE id = ?")
      .bind(...values, slug, new Date().toISOString(), id)
      .run();
    return { ok: true, id };
  }
  const added = newId();
  await db
    .prepare(
      `INSERT INTO jobs_openings (id, title, team, summary, body, kind, pay, hours, place, closes_on, slug, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM jobs_openings))`,
    )
    .bind(added, ...values, slug)
    .run();
  return { ok: true, id: added };
}

export async function setJobStatus(db: Database, id: string, status: JobStatus): Promise<void> {
  await db.prepare("UPDATE jobs_openings SET status = ?, updated_at = ? WHERE id = ?").bind(status, new Date().toISOString(), id).run();
}

export const moveJob = (db: Database, id: string, direction: -1 | 1): Promise<void> => moveRow(db, "jobs_openings", id, direction, { tie: "title" });

/** Deletes a job. Who applied for it stays, with the job's name. */
export async function deleteJob(db: Database, id: string): Promise<void> {
  await db.batch([db.prepare("UPDATE jobs_applications SET opening_id = NULL WHERE opening_id = ?").bind(id), db.prepare("DELETE FROM jobs_openings WHERE id = ?").bind(id)]);
}

export type ApplicationStatus = "new" | "talking" | "hired" | "declined";

export interface Application {
  readonly id: string;
  /** Empty for someone without a job in mind. */
  readonly job: string;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
  readonly message: string;
  readonly link: string | null;
  /** The file they attached: staff open it at /admin/files/<cv>. */
  readonly cv: string | null;
  readonly status: ApplicationStatus;
  readonly staffNote: string;
  readonly createdAt: string;
}

const APPLICATION = "id, opening_title AS job, name, email, phone, message, link, cv_file AS cv, status, staff_note AS staffNote, created_at AS createdAt";

/** What staff can do next with an application. */
export const APPLICATION_NEXT: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  new: ["talking", "declined"],
  talking: ["hired", "declined"],
  hired: ["talking"],
  declined: ["new"],
};

export const APPLICATION_VIEWS = { new: ["new"], talking: ["talking"], done: ["hired", "declined"] } as const satisfies Record<string, readonly ApplicationStatus[]>;
export type ApplicationView = keyof typeof APPLICATION_VIEWS;

export async function listApplications(db: Database, view: ApplicationView, limit = 200): Promise<Application[]> {
  const statuses = APPLICATION_VIEWS[view];
  const { results } = await db
    .prepare(`SELECT ${APPLICATION} FROM jobs_applications WHERE status IN (${statuses.map(() => "?").join(", ")}) ORDER BY created_at ${view === "new" ? "" : "DESC"} LIMIT ?`)
    .bind(...statuses, limit)
    .all<Application>();
  return results.map((row) => ({ ...row }));
}

export async function getApplication(db: Database, id: string): Promise<Application | null> {
  return db.prepare(`SELECT ${APPLICATION} FROM jobs_applications WHERE id = ?`).bind(id).first<Application>();
}

export interface ApplicationInput {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly message: string;
  readonly link: string;
  /** A document, or a photo of one. */
  readonly cv?: File | null;
}
export type ApplicationProblem = "name" | "email" | "message" | "link" | `cv.${"type" | "size" | "full"}`;

/** Keeps an application for a job, or with `job` null from someone without one in mind. */
export async function apply(
  tueely: TueelyServerContext,
  job: Pick<Job, "id" | "title"> | null,
  input: ApplicationInput,
): Promise<{ readonly ok: true; /** What they attached is called. */ readonly cv: string | null } | { readonly ok: false; readonly problem: ApplicationProblem }> {
  const { db, site } = tueely;
  const name = input.name.trim().slice(0, 80);
  if (!name) return { ok: false, problem: "name" };
  const email = input.email.trim().toLowerCase().slice(0, 160);
  if (!isEmailAddress(email)) return { ok: false, problem: "email" };
  const message = input.message.trim().slice(0, 4000);
  if (message.length < 10) return { ok: false, problem: "message" };
  const link = input.link.trim().slice(0, 500);
  if (link && !/^https:\/\/\S+$/.test(link)) return { ok: false, problem: "link" };
  const phone = input.phone.trim() ? (normalizePhone(input.phone, localeRegion(site.site.locale)) ?? input.phone.trim().slice(0, 30)) : null;
  const attached = input.cv?.size ? await saveAttachment(tueely, input.cv, "jobs.applications") : null;
  if (attached && !attached.ok) return { ok: false, problem: `cv.${attached.problem}` };
  await db
    .prepare("INSERT INTO jobs_applications (id, opening_id, opening_title, name, email, phone, message, link, cv_file) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(newId(), job?.id ?? null, job?.title ?? "", name, email, phone, message, link || null, attached?.file.id ?? null)
    .run();
  return { ok: true, cv: attached?.file.name ?? null };
}

/** Moves an application on. False when someone else did first. */
export async function setApplicationStatus(db: Database, id: string, from: ApplicationStatus, to: ApplicationStatus): Promise<boolean> {
  if (!APPLICATION_NEXT[from].includes(to)) return false;
  const row = await db.prepare("UPDATE jobs_applications SET status = ?, updated_at = ? WHERE id = ? AND status = ? RETURNING id").bind(to, new Date().toISOString(), id, from).first();
  return row !== null;
}

export async function saveApplicationNote(db: Database, id: string, note: string): Promise<void> {
  await db.prepare("UPDATE jobs_applications SET staff_note = ? WHERE id = ?").bind(note.slice(0, 2000), id).run();
}

/** Deletes an application, with what was attached to it. */
export async function deleteApplication(tueely: TueelyServerContext, id: string): Promise<void> {
  await deleteFile(tueely, (await getApplication(tueely.db, id))?.cv ?? null);
  await tueely.db.prepare("DELETE FROM jobs_applications WHERE id = ?").bind(id).run();
}

import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { jobs } from "./index.js";
import * as applicationsPage from "./routes/admin-applications.js";
import * as jobPage from "./routes/job-page.js";
import {
  apply,
  deleteApplication,
  deleteJob,
  getJob,
  isOpen,
  jobStructuredData,
  listApplications,
  listJobs,
  moveJob,
  saveJob,
  setApplicationStatus,
  setJobStatus,
  type ApplicationInput,
  type Job,
  type JobInput,
} from "./server.js";

const address = { street: "1 Example St", city: "Toronto", region: "ON", postalCode: "M5V 0A1", country: "CA" };
const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto", url: "https://demo.example", contact: { address } }, modules: [jobs()] };
// 22 December 2026, 23:30 in Toronto: already the 23rd in UTC.
const NOW = Date.parse("2026-12-23T04:30:00.000Z");

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, sqlite } = testDatabase("jobs"));
  ({ tueely } = testContext(config, { db }));
});
afterEach(() => vi.useRealTimers());

const details = (overrides: Partial<JobInput> = {}): JobInput => ({ title: "Line cook", team: "Kitchen", summary: "Work the oven.", body: "Five days.", kind: "full", pay: "$24 an hour", hours: "", place: "", closesOn: null, ...overrides });
async function open(overrides: Partial<JobInput> = {}): Promise<Job> {
  const saved = await saveJob(db, null, details(overrides));
  if (!saved.ok) throw new Error(saved.problem);
  await setJobStatus(db, saved.id, "open");
  return (await getJob(db, { id: saved.id }))!;
}
const letter = (overrides: Partial<ApplicationInput> = {}): ApplicationInput => ({ name: "Sam Okoro", email: "sam@example.com", phone: "", message: "I've cooked for ten years.", link: "", ...overrides });

describe("a job", () => {
  it("changes address with its title until it first opens", async () => {
    const saved = await saveJob(db, null, details({ title: "Cook" }));
    const id = saved.ok ? saved.id : "";
    await saveJob(db, id, details({ title: "Line cook" }));
    expect(await getJob(db, { slug: "line-cook" })).toMatchObject({ id, status: "draft" });
    await setJobStatus(db, id, "open");
    await saveJob(db, id, details({ title: "Head cook" }));
    expect(await getJob(db, { slug: "line-cook" })).toMatchObject({ title: "Head cook" });
  });

  it("stays open through its last day, on the business's clock", async () => {
    const last = await open({ closesOn: "2026-12-22" });
    expect(isOpen(tueely.site, last)).toBe(true);
    expect(isOpen(tueely.site, last, NOW + 3_600_000)).toBe(false);
    expect(await listJobs(db, { openOn: "2026-12-22" })).toHaveLength(1);
    expect(await listJobs(db, { openOn: "2026-12-23" })).toEqual([]);
    expect(await saveJob(db, null, details({ closesOn: "2026-13-40" }))).toEqual({ ok: false, problem: "date" });
    expect(await saveJob(db, null, details({ title: "" }))).toEqual({ ok: false, problem: "title" });
  });

  it("goes in the owner's order", async () => {
    await open({ title: "One" });
    const two = await open({ title: "Two" });
    await moveJob(db, two.id, -1);
    expect((await listJobs(db)).map((job) => job.title)).toEqual(["Two", "One"]);
  });

  it("tells job searches about itself, when there's an address to give them", async () => {
    const job = await open({ closesOn: "2027-01-31", kind: "part" });
    expect(jobStructuredData(tueely.site, job, "https://demo.example/jobs/line-cook")).toMatchObject({ employmentType: "PART_TIME", validThrough: "2027-01-31T23:59:59", jobLocation: { address: { addressLocality: "Toronto" } }, url: "https://demo.example/jobs/line-cook" });
    const nowhere = testContext({ ...config, site: { name: "Demo", timezone: "America/Toronto" } }).tueely.site;
    expect(jobStructuredData(nowhere, job, "https://demo.example/jobs/line-cook")).toBeNull();
  });
});

describe("applying", () => {
  it("keeps who applied and for what, after the job is gone too", async () => {
    const job = await open();
    expect(await apply(tueely, job, letter({ phone: "416 555 0100" }))).toEqual({ ok: true, cv: null });
    expect((await getJob(db, { id: job.id }))?.applied).toBe(1);
    await deleteJob(db, job.id);
    expect(await listApplications(db, "new")).toMatchObject([{ job: "Line cook", name: "Sam Okoro", phone: "+14165550100", status: "new" }]);
  });

  it("says what's wrong", async () => {
    const problem = async (overrides: Partial<ApplicationInput>) => {
      const result = await apply(tueely, null, letter(overrides));
      return result.ok ? null : result.problem;
    };
    expect(await problem({ name: "" })).toBe("name");
    expect(await problem({ email: "sam" })).toBe("email");
    expect(await problem({ message: "Hi" })).toBe("message");
    expect(await problem({ link: "http://example.com/cv" })).toBe("link");
  });

  it("keeps an attached CV for whoever reads applications, and deletes it with the application", async () => {
    const pdf = new File(["%PDF-1.7 made up"], "Okoro CV (new).pdf");
    expect(await apply(tueely, null, letter({ cv: pdf }))).toEqual({ ok: true, cv: "Okoro-CV-new.pdf" });
    const [application] = await listApplications(db, "new");
    expect(rows(sqlite, "SELECT id, permission, is_kept FROM core_files")).toEqual([{ id: application!.cv, permission: "jobs.applications", is_kept: 1 }]);
    await deleteApplication(tueely, application!.id);
    expect(rows(sqlite, "SELECT id FROM core_files")).toEqual([]);
    // A box left empty still sends a file, with nothing in it.
    expect(await apply(tueely, null, letter({ cv: new File([], "") }))).toEqual({ ok: true, cv: null });
    expect(await apply(tueely, null, letter({ cv: new File(["MZ"], "cv.exe") }))).toEqual({ ok: false, problem: "cv.type" });
    expect(await apply(tueely, null, letter({ cv: new File([new Uint8Array(1_500_001)], "cv.pdf") }))).toEqual({ ok: false, problem: "cv.size" });
  });

  it("moves on one step at a time, once", async () => {
    await apply(tueely, null, letter());
    const id = (await listApplications(db, "new"))[0]!.id;
    expect(await setApplicationStatus(db, id, "new", "hired")).toBe(false);
    expect(await setApplicationStatus(db, id, "new", "talking")).toBe(true);
    // Someone else had the page open from before.
    expect(await setApplicationStatus(db, id, "new", "declined")).toBe(false);
    expect(await setApplicationStatus(db, id, "talking", "hired")).toBe(true);
    expect(await listApplications(db, "done")).toHaveLength(1);
  });
});

describe("the pages", () => {
  it("takes an application while the job is open", async () => {
    const job = await open();
    const routes = [{ id: "job", path: "/jobs/:job", loader: jobPage.loader, action: jobPage.action, Component: jobPage.default }];
    const send = (cv: File, askCv = true) => {
      const body = new FormData();
      for (const [name, value] of Object.entries(letter())) if (typeof value === "string") body.set(name, value);
      body.set("cv", cv);
      return renderPage(testContext({ ...config, settings: { "jobs.askCv": askCv } }, { db }).context, routes, "https://demo.example/jobs/line-cook", { method: "POST", body, headers: { Origin: "https://demo.example" } });
    };
    expect(await send(new File(["MZ"], "cv.exe"))).toMatchObject({ actionData: { ok: false, field: "cv", message: "Send a PDF, a Word document or a photo." } });
    expect(await send(new File(["%PDF-1.7"], "cv.pdf"))).toMatchObject({ actionData: { ok: true } });
    expect(rows(sqlite, "SELECT id FROM core_files")).toHaveLength(1);
    // Where the form has no place for one, none is kept.
    expect(await send(new File(["%PDF-1.7"], "cv.pdf"), false)).toMatchObject({ actionData: { ok: true } });
    expect(rows(sqlite, "SELECT id FROM core_files")).toHaveLength(1);
    await setJobStatus(db, job.id, "closed");
    expect(await send(new File([], ""))).toMatchObject({ actionData: { ok: false, field: null } });
    expect(rows(sqlite, "SELECT id FROM jobs_applications")).toHaveLength(2);
  });

  it("asks for a CV once the owner says so, and for a link either way", async () => {
    await open();
    const routes = [{ id: "job", path: "/jobs/:job", loader: jobPage.loader, action: jobPage.action, Component: jobPage.default }];
    const form = async (settings: Record<string, unknown>) => {
      const shown = await renderPage(testContext({ ...config, settings }, { db }).context, routes, "https://demo.example/jobs/line-cook");
      if (shown instanceof Response) throw new Error("expected a page");
      return shown.html;
    };
    const plain = await form({});
    expect(plain).toContain("Link to your CV or work (optional)");
    expect(plain).not.toContain('type="file"');
    const asking = await form({ "jobs.askCv": true });
    expect(asking).toContain("Your CV (optional)");
    expect(asking).toContain("A link to your work (optional)");
    expect(asking).toContain('type="file"');
  });

  it("shows applications to a manager, and not to the rest of the team", async () => {
    await apply(tueely, null, letter());
    const routes = [{ id: "applications", path: "/admin/jobs/applications", loader: applicationsPage.loader, action: applicationsPage.action, Component: () => null }];
    for (const role of ["staff", "editor", "writer", "driver"] as const) {
      expect(await (await signedIn(config, db, { id: role, name: role, role })).open(routes, "/admin/jobs/applications")).toMatchObject({ status: 403 });
    }
    expect(await (await signedIn(config, db, { id: "tomas", name: "Tomas", role: "manager" })).open(routes, "/admin/jobs/applications")).toMatchObject({ status: 200 });
  });
});

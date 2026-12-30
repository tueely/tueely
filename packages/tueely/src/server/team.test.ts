import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { defineModule, type SiteConfig, type StaffRole } from "../core/index.js";
import { rows, testContext, testDatabase } from "../testing/index.js";
import type { Database } from "./database.js";
import { getStaff, signInWithGoogleAccount, type StaffMember } from "./staff.js";
import { addTeamMember, letIn, listAccessRequests, listTeam, removeTeamMember, saveRolePermissions, setOwnName, setTeamActive, setTeamRole, shownTo, turnAway, updateTeamMember } from "./team.js";

const shop = defineModule({ name: "shop", package: "x", vocabulary: { "shop.sell": "Sell" }, permissions: { "shop.sell": { label: "shop.sell", roles: ["manager", "staff"] } } });
const CONFIG: SiteConfig = { site: { name: "Demo" }, modules: [shop], admin: true };
const REAL = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret", SITE_ENV: "prod", ADMIN_EMAILS: "owner@example.com" };

let db: Database;
let sqlite: DatabaseSync;
beforeEach(() => {
  ({ db, sqlite } = testDatabase());
});

const setUp = (env: Record<string, unknown> = REAL, config = CONFIG) => testContext(config, { db, env });
/** Signs in, and gives who it is and how to look again later. */
async function signIn(email: string, env?: Record<string, unknown>) {
  const result = await signInWithGoogleAccount(setUp(env).tueely, new Request("https://demo.example/admin"), { id: `google-${email}`, email });
  if (!result.ok) return null;
  const cookie = result.headers.getSetCookie()[0]?.split(";")[0] ?? "";
  const look = () => getStaff(setUp(env).context, new Request("https://demo.example/admin", { headers: { Cookie: cookie } }));
  return { staff: (await look())!, look };
}
/** Someone on the team who's signed in, with a role. */
async function member(email: string, role: StaffRole) {
  const { tueely } = setUp();
  await addTeamMember(tueely, (await signIn("owner@example.com"))!.staff, { email, role });
  return (await signIn(email))!;
}
const team = async (env?: Record<string, unknown>) => (await listTeam(setUp(env).tueely)).map(({ name, role, isActive }) => [name, role, isActive]);

describe("the team", () => {
  it("is added to by the address of a Google account, which is their name until there's another", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    expect(await addTeamMember(tueely, owner, { email: " Riley@Rocketmail.example ", role: "staff" })).toMatchObject({ ok: true });
    expect(await addTeamMember(tueely, owner, { email: "morgan@example.com", role: "editor", name: "Morgan Lee" })).toMatchObject({ ok: true });
    expect(await team()).toEqual([["owner@example.com", "owner", true], ["Morgan Lee", "editor", true], ["riley@rocketmail.example", "staff", true]]);
    expect((await signIn("riley@rocketmail.example"))?.staff).toMatchObject({ role: "staff", email: "riley@rocketmail.example" });

    expect(await addTeamMember(tueely, owner, { email: "riley@rocketmail.example", role: "staff" })).toEqual({ ok: false, problem: "emailTaken" });
    expect(await addTeamMember(tueely, owner, { email: "riley", role: "staff" })).toEqual({ ok: false, problem: "badEmail" });
    expect(await addTeamMember(tueely, owner, { email: "owner@example.com", role: "staff" })).toEqual({ ok: false, problem: "named" });
  });

  it("lets owners move everyone up and down, owners too, from the next thing they do", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    const riley = await member("riley@example.com", "staff");
    expect(await setTeamRole(tueely, owner, riley.staff.id, "owner")).toEqual({ ok: true });
    expect((await riley.look())?.role).toBe("owner");
    // Now they're an owner, they can move others, but not themselves nor who the site's secrets name.
    const morgan = await member("morgan@example.com", "manager");
    expect(await setTeamRole(tueely, (await riley.look())!, morgan.staff.id, "writer")).toEqual({ ok: true });
    expect((await morgan.look())?.role).toBe("writer");
    expect(await setTeamRole(tueely, (await riley.look())!, riley.staff.id, "manager")).toEqual({ ok: false, problem: "self" });
    expect(await setTeamRole(tueely, (await riley.look())!, owner.id, "manager")).toEqual({ ok: false, problem: "named" });
    expect(await setTeamRole(tueely, owner, riley.staff.id, "staff")).toEqual({ ok: true });
    expect((await riley.look())?.role).toBe("staff");
    expect(rows(sqlite, "SELECT actor, summary FROM core_activity ORDER BY id DESC LIMIT 1")).toEqual([{ actor: "owner@example.com", summary: expect.stringContaining("riley@example.com") }]);
  });

  it("lets anyone else manage only those below them", async () => {
    const { tueely } = setUp();
    const morgan = (await member("morgan@example.com", "manager")).staff;
    const riley = (await member("riley@example.com", "staff")).staff;
    const other = (await member("other@example.com", "manager")).staff;
    expect(await addTeamMember(tueely, morgan, { email: "new@example.com", role: "manager" })).toEqual({ ok: false, problem: "cantManage" });
    expect(await setTeamRole(tueely, morgan, riley.id, "owner")).toEqual({ ok: false, problem: "cantManage" });
    expect(await setTeamRole(tueely, morgan, riley.id, "editor")).toEqual({ ok: true });
    for (const change of [setTeamRole(tueely, morgan, other.id, "staff"), setTeamActive(tueely, morgan, other.id, false), removeTeamMember(tueely, morgan, other.id), updateTeamMember(tueely, morgan, other.id, { name: "X" })]) {
      expect(await change).toEqual({ ok: false, problem: "cantManage" });
    }
  });

  it("signs someone out who's paused, removed or whose place goes to another account", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    const riley = await member("riley@example.com", "staff");
    await setTeamActive(tueely, owner, riley.staff.id, false);
    expect(await riley.look()).toBeNull();
    await setTeamActive(tueely, owner, riley.staff.id, true);
    const again = (await signIn("riley@example.com"))!;
    // Only their name is changed: they stay signed in.
    await updateTeamMember(tueely, owner, riley.staff.id, { name: "Riley Cook", email: "riley@example.com" });
    expect((await again.look())?.name).toBe("Riley Cook");
    await updateTeamMember(tueely, owner, riley.staff.id, { name: "", email: "riley.cook@example.com" });
    expect(await again.look()).toBeNull();
    expect(await signIn("riley@example.com")).toBeNull();
    expect((await signIn("riley.cook@example.com"))?.staff).toMatchObject({ id: riley.staff.id, name: "riley.cook@example.com" });
    await removeTeamMember(tueely, owner, riley.staff.id);
    expect(await signIn("riley.cook@example.com")).toBeNull();
  });

  it("shows owners who signed in without being on it, to let in with a role or not", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    expect([await signIn("ines@example.com"), await signIn("stranger@example.com")]).toEqual([null, null]);
    expect((await listAccessRequests(tueely)).map((entry) => entry.email).sort()).toEqual(["ines@example.com", "stranger@example.com"]);
    expect(await letIn(tueely, owner, "google-ines@example.com", "owner")).toEqual({ ok: true });
    expect(await turnAway(tueely, "google-stranger@example.com")).toEqual({ ok: true });
    expect(await listAccessRequests(tueely)).toEqual([]);
    expect((await signIn("ines@example.com"))?.staff).toMatchObject({ role: "owner", name: "ines@example.com" });
    expect(await signIn("stranger@example.com")).toBeNull();
    expect(await letIn(tueely, owner, "google-nobody", "staff")).toEqual({ ok: false, problem: "notFound" });
    const manager = (await member("morgan@example.com", "manager")).staff;
    expect(await letIn(tueely, manager, "google-stranger@example.com", "manager")).toEqual({ ok: false, problem: "cantManage" });
  });

  it("gives an address that belongs to another account now to that one, once an owner says so", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    const before = await member("shared@example.com", "manager");
    await signInWithGoogleAccount(tueely, new Request("https://demo.example/admin"), { id: "another-account", email: "shared@example.com" });
    expect(await letIn(tueely, owner, "another-account", "staff")).toEqual({ ok: true });
    expect(await before.look()).toBeNull();
    expect(rows(sqlite, "SELECT google_id, role FROM core_staff WHERE email = 'shared@example.com'")).toEqual([{ google_id: "another-account", role: "staff" }]);
  });

  it("knows someone added after they asked, by the account they asked with", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    await signIn("ines@example.com");
    await addTeamMember(tueely, owner, { email: "ines@example.com", role: "editor", name: "Ines" });
    expect(rows(sqlite, "SELECT google_id FROM core_staff WHERE name = 'Ines'")).toEqual([{ google_id: "google-ines@example.com" }]);
    expect(await listAccessRequests(tueely)).toEqual([]);
  });

  it("lets everyone change their own name, and nothing else of their own", async () => {
    const riley = await member("riley@example.com", "staff");
    await setOwnName(setUp().tueely, riley.staff, "  Riley Cook ");
    expect((await riley.look())?.name).toBe("Riley Cook");
    await setOwnName(setUp().tueely, riley.staff, " ");
    expect((await riley.look())?.name).toBe("riley@example.com");
  });
});

describe("on an open test site", () => {
  const TEST = { ...REAL, SITE_ENV: "dev", ADMIN_EMAILS: "" };

  it("shows everyone's address shortened but one's own", async () => {
    const visitor = (await signIn("visitor@example.com", TEST))!.staff as StaffMember;
    await signIn("another@example.com", TEST);
    const { tueely } = setUp(TEST);
    expect((await listTeam(tueely)).map((entry) => shownTo(tueely, visitor, entry).email)).toEqual(["an…@example.com", "visitor@example.com"]);
    await addTeamMember(tueely, visitor, { email: "riley@example.com", role: "staff" });
    expect(rows(sqlite, "SELECT actor, summary FROM core_activity")).toEqual([{ actor: "vi…@example.com", summary: expect.stringContaining("ri…@example.com") }]);
    expect(JSON.stringify(rows(sqlite, "SELECT * FROM core_activity"))).not.toContain("riley@");
  });

  it("leaves nobody there who only came because it was open, on the real site", async () => {
    await signIn("visitor@example.com", TEST);
    expect(await team(TEST)).toEqual([["visitor@example.com", "owner", true]]);
    expect(await team(REAL)).toEqual([]);
  });
});

describe("what each role may do", () => {
  it("changes for the roles that are given, and leaves the others and what isn't shown alone", async () => {
    const { tueely } = setUp();
    const owner = (await signIn("owner@example.com"))!.staff;
    await saveRolePermissions(tueely, owner, { staff: [], writer: ["shop.sell"] });
    await saveRolePermissions(setUp().tueely, owner, { staff: ["shop.sell", "core.settings"] });
    expect(await setUp().tueely.settings.get("core.permissions")).toEqual({ staff: ["shop.sell", "core.settings"], writer: ["shop.sell"] });
    await saveRolePermissions(setUp().tueely, owner, null);
    expect(await setUp().tueely.settings.get("core.permissions")).toEqual({});
  });
});

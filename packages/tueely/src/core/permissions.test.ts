import { describe, expect, it } from "vitest";
import { canManageRole, checkRolePermissions, defaultRolePermissions, permissionsFor, storedRole, type PermissionDefinition } from "./permissions.js";

const all = new Map<string, PermissionDefinition>([
  ["ordering.board", { label: "x", roles: ["manager", "staff"] }],
  ["ordering.refunds", { label: "x", roles: ["manager"] }],
  ["ordering.deliver", { label: "x", roles: ["driver"] }],
  ["core.team", { label: "x" }],
]);

describe("permissions", () => {
  it("gives the owner everything", () => {
    expect([...permissionsFor("owner", all)].sort()).toEqual(["core.team", "ordering.board", "ordering.deliver", "ordering.refunds"]);
  });

  it("gives each role its defaults until the owner changes them", () => {
    expect([...permissionsFor("staff", all)]).toEqual(["ordering.board"]);
    expect(defaultRolePermissions(all)).toEqual({
      manager: ["ordering.board", "ordering.refunds"],
      staff: ["ordering.board"],
      driver: ["ordering.deliver"],
      editor: [],
      writer: [],
    });
  });

  it("keeps the newer roles beside the least trusted old one, so an older release gives less access", () => {
    expect(storedRole("editor")).toEqual({ role: "driver", level: "editor" });
    expect(storedRole("writer")).toEqual({ role: "driver", level: "writer" });
    expect(storedRole("manager")).toEqual({ role: "manager", level: null });
  });

  it("lets people manage only roles below their own", () => {
    expect(canManageRole("manager", "editor")).toBe(true);
    expect(canManageRole("editor", "writer")).toBe(true);
    expect(canManageRole("writer", "editor")).toBe(false);
    expect(canManageRole("editor", "editor")).toBe(false);
  });

  it("uses what the owner chose for a role, and only that", () => {
    const chosen = checkRolePermissions({ staff: ["ordering.board", "ordering.refunds"] }, all);
    expect([...permissionsFor("staff", all, chosen)]).toEqual(["ordering.board", "ordering.refunds"]);
    expect([...permissionsFor("manager", all, chosen)]).toEqual(["ordering.board", "ordering.refunds"]);
  });

  it("drops permissions that no longer exist and ignores anything unreadable", () => {
    expect(checkRolePermissions({ staff: ["gone.away", "ordering.board", 3, "ordering.board"], owner: ["x"] }, all)).toEqual({
      staff: ["ordering.board"],
    });
    expect(checkRolePermissions("nonsense", all)).toEqual({});
    expect(checkRolePermissions({ staff: "ordering.board" }, all)).toEqual({});
  });

  it("lets people manage only roles below their own, and the owner everyone", () => {
    expect(canManageRole("owner", "owner")).toBe(true);
    expect(canManageRole("manager", "staff")).toBe(true);
    expect(canManageRole("manager", "manager")).toBe(false);
    expect(canManageRole("manager", "owner")).toBe(false);
    expect(canManageRole("staff", "driver")).toBe(true);
  });
});

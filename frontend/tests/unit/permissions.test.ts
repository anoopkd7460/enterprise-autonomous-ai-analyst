import { describe, expect, it } from "vitest";
import {
  hasPermission,
  isValidRole,
} from "../../src/lib/permissions";

describe("role permissions", () => {
  it("allows administrators to manage users", () => {
    expect(
      hasPermission("admin", "manage_users"),
    ).toBe(true);
  });

  it("allows administrators to manage resources", () => {
    expect(
      hasPermission("admin", "manage_resources"),
    ).toBe(true);
  });

  it("allows analysts to execute analysis", () => {
    expect(
      hasPermission("analyst", "run_analysis"),
    ).toBe(true);
  });

  it("prevents analysts from managing users", () => {
    expect(
      hasPermission("analyst", "manage_users"),
    ).toBe(false);
  });

  it("allows viewers to view results", () => {
    expect(
      hasPermission("viewer", "view_results"),
    ).toBe(true);
  });

  it("prevents viewers from running analysis", () => {
    expect(
      hasPermission("viewer", "run_analysis"),
    ).toBe(false);
  });

  it("rejects unknown roles", () => {
    expect(isValidRole("superuser")).toBe(false);
  });

  it("rejects missing roles", () => {
    expect(isValidRole(undefined)).toBe(false);
  });

  it.each(["admin", "analyst", "viewer"])(
    "accepts the valid role %s",
    (role) => {
      expect(isValidRole(role)).toBe(true);
    },
  );
});

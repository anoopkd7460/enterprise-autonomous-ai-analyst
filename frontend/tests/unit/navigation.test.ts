import {
  describe,
  expect,
  it,
} from "vitest";

import {
  getNavigationItems,
  isActiveNavigation,
} from "@/lib/navigation";

describe("role-aware navigation", () => {
  it("returns all seven sections for administrators", () => {
    expect(getNavigationItems("admin")).toHaveLength(7);
  });

  it("returns five sections for analysts", () => {
    expect(getNavigationItems("analyst")).toHaveLength(5);
  });

  it("returns overview, documents and analytics for viewers", () => {
    const labels = getNavigationItems("viewer").map(
      (item) => item.label,
    );

    expect(labels).toEqual([
      "Overview",
      "Documents",
      "Analytics",
    ]);
  });

  it("excludes user management for analysts", () => {
    expect(
      getNavigationItems("analyst").some(
        (item) => item.href === "/users",
      ),
    ).toBe(false);
  });

  it("excludes resource management for analysts", () => {
    expect(
      getNavigationItems("analyst").some(
        (item) => item.href === "/resources",
      ),
    ).toBe(false);
  });

  it("excludes analysis execution for viewers", () => {
    expect(
      getNavigationItems("viewer").some(
        (item) => item.href === "/analysis",
      ),
    ).toBe(false);
  });

  it("keeps the existing dashboard route available", () => {
    const dashboard = getNavigationItems("admin").find(
      (item) => item.href === "/dashboard",
    );

    expect(dashboard?.available).toBe(true);
  });

  it("does not expose unfinished pages as active links", () => {
    const available = getNavigationItems("admin")
      .filter((item) => item.available)
      .map((item) => item.href);

    expect(available).toEqual(["/dashboard", "/analysis", "/datasets", "/documents"]);
  });

  it("matches the current route", () => {
    expect(
      isActiveNavigation("/dashboard", "/dashboard"),
    ).toBe(true);
  });

  it("matches nested routes", () => {
    expect(
      isActiveNavigation("/datasets/details", "/datasets"),
    ).toBe(true);
  });

  it("rejects unrelated routes", () => {
    expect(
      isActiveNavigation("/documents", "/datasets"),
    ).toBe(false);
  });

  it("rejects similar but unrelated route prefixes", () => {
    expect(
      isActiveNavigation("/datasets-old", "/datasets"),
    ).toBe(false);
  });
});

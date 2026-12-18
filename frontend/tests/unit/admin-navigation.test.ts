import {
  describe,
  expect,
  it,
} from "vitest";

import {
  getAdminNavigationItems,
  getWorkspaceNavigationItems,
} from "@/lib/admin-navigation";

describe("administration navigation", () => {
  it("returns three administration modules for admins", () => {
    expect(
      getAdminNavigationItems("admin"),
    ).toHaveLength(3);
  });

  it.each(["analyst", "viewer"] as const)(
    "does not expose administration to %s",
    (role) => {
      expect(
        getAdminNavigationItems(role),
      ).toEqual([]);
    },
  );

  it("enables the architecture route", () => {
    expect(
      getAdminNavigationItems("admin")
        .find(
          (item) =>
            item.href === "/admin/architecture",
        )?.available,
    ).toBe(true);
  });

  it("enables both management routes alongside architecture", () => {
    const available =
      getAdminNavigationItems("admin")
        .filter((item) => item.available)
        .map((item) => item.href);

    expect(available).toEqual([
      "/admin/architecture",
      "/users",
      "/resources",
    ]);
  });

  it("keeps administration outside business navigation", () => {
    const routes =
      getWorkspaceNavigationItems("admin")
        .map((item) => item.href);

    expect(routes).not.toContain("/users");
    expect(routes).not.toContain("/resources");
    expect(routes).not.toContain(
      "/admin/architecture",
    );
    expect(routes).toContain("/dashboard");
  });

  it("does not modify the shared navigation configuration", () => {
    const items =
      getAdminNavigationItems("admin");

    items[0].available = false;

    expect(
      getAdminNavigationItems("admin")[0]
        .available,
    ).toBe(true);
  });
});

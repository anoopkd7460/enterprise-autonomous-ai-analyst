import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/server/current-user", () => ({
  requireAuthenticatedUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`Redirect:${path}`);
  }),
}));

vi.mock(
  "@/features/analytics/analytics-workspace",
  () => ({
    AnalyticsWorkspace: () => null,
  }),
);

import AnalyticsPage from "@/app/(protected)/analytics/page";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import type { UserRole } from "@/types/auth";

function setUser(role: UserRole, active = true) {
  vi.mocked(requireAuthenticatedUser)
    .mockResolvedValue({
      id: "analytics-test-user",
      email: `${role}@example.invalid`,
      role,
      is_active: active,
    });
}

describe("Analytics page authorization", () => {
  it.each(["admin", "analyst"] as const)(
    "allows active %s accounts",
    async (role) => {
      setUser(role);

      expect(await AnalyticsPage()).toBeTruthy();
    },
  );

  it("redirects viewers", async () => {
    setUser("viewer");

    await expect(AnalyticsPage())
      .rejects.toThrow("Redirect:/dashboard");
  });

  it("redirects inactive users", async () => {
    setUser("analyst", false);

    await expect(AnalyticsPage())
      .rejects.toThrow("Redirect:/dashboard");
  });

  it("requires an authenticated session", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockRejectedValueOnce(
        new Error("Redirect:/login"),
      );

    await expect(AnalyticsPage())
      .rejects.toThrow("Redirect:/login");
  });
});

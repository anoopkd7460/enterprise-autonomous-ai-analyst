import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock(
  "server-only",
  () => ({}),
);

vi.mock(
  "next/navigation",
  () => ({
    redirect: vi.fn(
      (path: string): never => {
        throw new Error(
          `REDIRECT:${path}`,
        );
      },
    ),
  }),
);

vi.mock(
  "@/lib/server/current-user",
  () => ({
    requireAuthenticatedUser: vi.fn(),
  }),
);

import DatasetsPage from "@/app/(protected)/datasets/page";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import type {
  AuthenticatedUser,
  UserRole,
} from "@/types/auth";

function createUser(
  role: UserRole,
): AuthenticatedUser {

  return {
    id: "dataset-page-test-user",
    email: `${role}@example.invalid`,
    is_active: true,
    role,
  };

}

beforeEach(() => {

  vi.mocked(
    requireAuthenticatedUser,
  ).mockReset();

});

describe("Dataset page authorization", () => {

  it.each([
    "admin",
    "analyst",
  ] as const)(
    "allows %s accounts",
    async (role) => {

      vi.mocked(
        requireAuthenticatedUser,
      ).mockResolvedValue(
        createUser(role),
      );

      await expect(
        DatasetsPage(),
      ).resolves.toBeTruthy();

    },
  );

  it("redirects viewer accounts", async () => {

    vi.mocked(
      requireAuthenticatedUser,
    ).mockResolvedValue(
      createUser("viewer"),
    );

    await expect(
      DatasetsPage(),
    ).rejects.toThrow(
      "REDIRECT:/dashboard",
    );

  });

  it("preserves login redirection", async () => {

    vi.mocked(
      requireAuthenticatedUser,
    ).mockRejectedValue(
      new Error("REDIRECT:/login"),
    );

    await expect(
      DatasetsPage(),
    ).rejects.toThrow(
      "REDIRECT:/login",
    );

  });

  it("fails closed when authentication is unavailable", async () => {

    vi.mocked(
      requireAuthenticatedUser,
    ).mockRejectedValue(
      new Error(
        "Authentication unavailable",
      ),
    );

    await expect(
      DatasetsPage(),
    ).rejects.toThrow(
      "Authentication unavailable",
    );

  });

});

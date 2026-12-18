import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

vi.mock(
  "next/navigation",
  () => ({
    redirect: vi.fn((path: string): never => {
      throw new Error(`REDIRECT:${path}`);
    }),
  }),
);

vi.mock(
  "@/lib/server/current-user",
  () => ({
    requireAuthenticatedUser: vi.fn(),
  }),
);

import {
  requireAdmin,
} from "@/lib/server/require-admin";

import ArchitecturePage from "@/app/(protected)/admin/architecture/page";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import {
  redirect,
} from "next/navigation";

import type {
  AuthenticatedUser,
  UserRole,
} from "@/types/auth";

function makeUser(
  role: UserRole,
  active = true,
): AuthenticatedUser {
  return {
    id: "test-user",
    email: `${role}@example.invalid`,
    is_active: active,
    role,
  };
}

beforeEach(() => {
  vi.clearAllMocks();

  vi.mocked(requireAuthenticatedUser)
    .mockReset();
});

describe("administrator authorization", () => {
  it("allows active administrators", async () => {
    const user = makeUser("admin");

    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(user);

    await expect(
      requireAdmin(),
    ).resolves.toEqual(user);

    expect(redirect)
      .not.toHaveBeenCalled();
  });

  it.each(["analyst", "viewer"] as const)(
    "rejects authenticated %s accounts",
    async (role) => {
      vi.mocked(requireAuthenticatedUser)
        .mockResolvedValue(makeUser(role));

      await expect(
        requireAdmin(),
      ).rejects.toThrow(
        "REDIRECT:/dashboard",
      );
    },
  );

  it("rejects inactive administrators", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(
        makeUser("admin", false),
      );

    await expect(
      requireAdmin(),
    ).rejects.toThrow(
      "REDIRECT:/dashboard",
    );
  });

  it("preserves unauthenticated login redirection", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockRejectedValue(
        new Error("REDIRECT:/login"),
      );

    await expect(
      requireAdmin(),
    ).rejects.toThrow(
      "REDIRECT:/login",
    );
  });

  it("fails closed when authentication is unavailable", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockRejectedValue(
        new Error("Authentication unavailable"),
      );

    await expect(
      requireAdmin(),
    ).rejects.toThrow(
      "Authentication unavailable",
    );
  });

  it("protects the actual architecture page from analysts", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(
        makeUser("analyst"),
      );

    await expect(
      ArchitecturePage(),
    ).rejects.toThrow(
      "REDIRECT:/dashboard",
    );
  });

  it("protects the actual architecture page from viewers", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(
        makeUser("viewer"),
      );

    await expect(
      ArchitecturePage(),
    ).rejects.toThrow(
      "REDIRECT:/dashboard",
    );
  });

  it("returns the architecture page for administrators", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(
        makeUser("admin"),
      );

    const page = await ArchitecturePage();

    expect(page).toBeTruthy();

    expect(redirect)
      .not.toHaveBeenCalled();
  });
});

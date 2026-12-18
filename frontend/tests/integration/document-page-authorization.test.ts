import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string): never => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("@/lib/server/current-user", () => ({
  requireAuthenticatedUser: vi.fn(),
}));

import DocumentsPage from "@/app/(protected)/documents/page";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import type {
  AuthenticatedUser,
  UserRole,
} from "@/types/auth";

function createUser(
  role: UserRole,
  active = true,
): AuthenticatedUser {
  return {
    id: "document-page-test-user",
    email: `${role}@example.invalid`,
    role,
    is_active: active,
  };
}

beforeEach(() => {
  vi.mocked(requireAuthenticatedUser).mockReset();
});

describe("Document page authorization", () => {
  it.each(["admin", "analyst"] as const)(
    "allows %s document modification",
    async (role) => {
      vi.mocked(requireAuthenticatedUser)
        .mockResolvedValue(createUser(role));

      const result = await DocumentsPage();

      expect(result.props.canModify).toBe(true);
    },
  );

  it("permits read-only viewer access", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(createUser("viewer"));

    const result = await DocumentsPage();

    expect(result.props.canModify).toBe(false);
  });

  it("rejects inactive accounts", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockResolvedValue(createUser("analyst", false));

    await expect(DocumentsPage())
      .rejects.toThrow("REDIRECT:/dashboard");
  });

  it("preserves login redirection", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockRejectedValue(new Error("REDIRECT:/login"));

    await expect(DocumentsPage())
      .rejects.toThrow("REDIRECT:/login");
  });

  it("fails closed when authentication is unavailable", async () => {
    vi.mocked(requireAuthenticatedUser)
      .mockRejectedValue(
        new Error("Authentication unavailable"),
      );

    await expect(DocumentsPage())
      .rejects.toThrow("Authentication unavailable");
  });
});

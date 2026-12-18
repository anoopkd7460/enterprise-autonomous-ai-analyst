import { expect, it, vi } from "vitest";
import type { AuthenticatedUser } from "@/types/auth";
import UsersPage from "@/app/(protected)/users/page";
import ResourcesPage from "@/app/(protected)/resources/page";
const authenticate = vi.hoisted(() => vi.fn<() => Promise<AuthenticatedUser>>());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/current-user", () => ({ requireAuthenticatedUser: authenticate }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));

const actor: AuthenticatedUser = {
  id: "00000000-0000-4000-8000-000000000001", email: "admin@example.invalid",
  role: "admin", is_active: true,
};

it.each(["analyst", "viewer", "inactive admin"] as const)("blocks %s on both pages", async role => {
  authenticate.mockResolvedValue(role === "inactive admin" ? { ...actor, is_active: false } : { ...actor, role });
  await expect(UsersPage()).rejects.toThrow("/dashboard");
  await expect(ResourcesPage()).rejects.toThrow("/dashboard");
});

it("passes the authenticated administrator ID to the directory", async () => {
  authenticate.mockResolvedValue(actor);
  expect((await UsersPage()).props.currentUserId).toBe(actor.id);
  expect((await ResourcesPage()).type).toBeDefined();
});

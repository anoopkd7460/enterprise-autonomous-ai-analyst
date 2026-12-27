// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UsersWorkspace } from "@/features/admin/users-workspace";
import { ResourcesWorkspace } from "@/features/admin/resources-workspace";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const account = (n: number) => ({
  id: id(n), email: "user" + n + "@example.invalid", role: "viewer" as const,
  is_active: true, created_at: "2026-01-01T00:00:00Z",
});
const actor = { ...account(1), role: "admin" as const };
const user = account(2);
const metadata = { limit: 20, offset: 0, has_more: false };
const users = { ...metadata, users: [actor, user] };
const resource = {
  id: id(90), resource_type: "document", name: "Annual report",
  owner_email: actor.email, owner_id: actor.id, grant_count: 0,
};
const resources = { ...metadata, resources: [resource] };
const grants = { ...metadata, resource_id: resource.id, grants: [] };
const grant = { resource_id: resource.id, user_id: user.id, user_email: user.email,
  user_is_active: true, user_role: user.role };
const http = vi.fn<typeof fetch>();
const reply = (data: unknown, status = 200) => http.mockResolvedValueOnce(Response.json(data, { status }));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const edit = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const endpoint = "/api/admin/resources/" + resource.id + "/grants/" + user.id;

beforeEach(() => {
  http.mockReset();
  vi.stubGlobal("fetch", http);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(cleanup);

it("uses the signed-in ID, respects cancellation and refreshes role and status", async () => {
  reply(users);
  render(<UsersWorkspace currentUserId={actor.id} />);
  expect(await screen.findByLabelText("Role for " + actor.email)).toBeDisabled();
  expect(button("Deactivate " + actor.email)).toBeDisabled();
  vi.mocked(window.confirm).mockReturnValueOnce(false);
  fireEvent.click(button("Deactivate " + user.email));
  expect(http).toHaveBeenCalledTimes(1);
  const analyst = { ...user, role: "analyst" };
  reply(analyst);
  reply({ ...metadata, users: [actor, analyst] });
  edit("Role for " + user.email, "analyst");
  await waitFor(() => expect(screen.getByLabelText("Role for " + user.email)).toHaveValue("analyst"));
  const inactive = { ...analyst, is_active: false };
  reply(inactive);
  reply({ ...metadata, users: [actor, inactive] });
  fireEvent.click(button("Deactivate " + user.email));
  expect(await screen.findByRole("button", { name: "Activate " + user.email })).toBeEnabled();
  expect(http).toHaveBeenCalledWith("/api/admin/users/" + user.id,
    expect.objectContaining({ method: "PATCH", body: JSON.stringify({ is_active: false }) }));
});

it("validates before creation, prevents repeated submissions and clears credentials", async () => {
  reply({ ...metadata, users: [] });
  render(<UsersWorkspace currentUserId={actor.id} />);
  await screen.findByText("No accounts on this page.");
  edit("Email address", user.email.toUpperCase());
  edit("Password", "short");
  fireEvent.click(button("Create user"));
  expect(screen.getByRole("alert")).toHaveTextContent("valid email");
  expect(http).toHaveBeenCalledTimes(1);
  edit("Password", "temporary-test-value");
  reply(user, 201);
  reply(users);
  const submit = button("Create user");
  fireEvent.click(submit);
  fireEvent.submit(submit.closest("form")!);
  await screen.findByText(user.email);
  expect(http).toHaveBeenCalledTimes(3);
  expect(http).toHaveBeenCalledWith("/api/admin/users", expect.objectContaining({
    method: "POST", body: JSON.stringify({ email: user.email, password: "temporary-test-value", role: "viewer" }),
  }));
  expect(screen.getByLabelText("Password")).toHaveValue("");
});

it("retries reads and reconciles uncertain writes without repeating them or exposing details", async () => {
  reply({}, 503);
  render(<UsersWorkspace currentUserId={actor.id} />);
  reply(users);
  fireEvent.click(await screen.findByRole("button", { name: "Retry users" }));
  reply({ message: "sensitive error" }, 502);
  reply(users);
  fireEvent.click(await screen.findByRole("button", { name: "Deactivate " + user.email }));
  await screen.findByText(/Change unconfirmed/);
  await screen.findByText(user.email);
  expect(screen.queryByText(/sensitive error/)).toBeNull();
  expect(http).toHaveBeenCalledTimes(4);
});

it("paginates candidates, excludes inactive users and owners, and refreshes after PUT and DELETE", async () => {
  reply(resources);
  render(<ResourcesWorkspace />);
  const inactive = { ...account(3), is_active: false };
  reply(grants);
  reply({ ...metadata, has_more: true, users: [actor, inactive, ...Array.from({ length: 18 }, (_, i) => account(i + 4))] });
  fireEvent.click(await screen.findByRole("button", { name: /Annual report/ }));
  await screen.findByText("No grants on this page.");
  expect(screen.queryByRole("option", { name: actor.email })).toBeNull();
  expect(screen.queryByRole("option", { name: inactive.email })).toBeNull();
  reply({ ...metadata, offset: 20, users: [user] });
  fireEvent.click(button("Next accounts"));
  await screen.findByRole("option", { name: user.email });
  expect(http).toHaveBeenCalledWith("/api/admin/users?limit=20&offset=20", expect.anything());
  edit("Active account", user.id);
  reply(grant);
  reply({ ...metadata, resources: [{ ...resource, grant_count: 1 }] });
  reply({ ...grants, grants: [grant] });
  reply(users);
  fireEvent.click(button("Grant access"));
  const revoke = await screen.findByRole("button", { name: "Revoke access for " + user.email });
  expect(http).toHaveBeenCalledWith(endpoint, expect.objectContaining({ method: "PUT" }));
  expect(screen.getByText("1 grant")).toBeInTheDocument();
  vi.mocked(window.confirm).mockReturnValueOnce(false);
  fireEvent.click(revoke);
  expect(http).not.toHaveBeenCalledWith(endpoint, expect.objectContaining({ method: "DELETE" }));
  reply({ resource_id: resource.id, user_id: user.id, revoked: true });
  reply(resources);
  reply(grants);
  reply(users);
  fireEvent.click(revoke);
  await screen.findByText("No grants on this page.");
  expect(http).toHaveBeenCalledWith(endpoint, expect.objectContaining({ method: "DELETE" }));
  expect(screen.getByText("0 grants")).toBeInTheDocument();
});

it("ignores old grants when a different resource is selected", async () => {
  const other = { ...resource, id: id(91), name: "Quarterly report" };
  reply({ ...metadata, resources: [resource, other] });
  render(<ResourcesWorkspace />);
  let finish!: (response: Response) => void;
  http.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  reply(users);
  fireEvent.click(await screen.findByRole("button", { name: /Annual report/ }));
  reply({ ...grants, resource_id: other.id });
  reply(users);
  fireEvent.click(button(/Quarterly report/));
  await screen.findByText("No grants on this page.");
  await act(async () => finish(Response.json({ ...grants, grants: [grant] })));
  expect(screen.queryByRole("button", { name: /Revoke/ })).toBeNull();
});

it("clears stale access controls when the resource disappears during a grant", async () => {
  reply(resources);
  render(<ResourcesWorkspace />);
  reply(grants);
  reply(users);
  fireEvent.click(await screen.findByRole("button", { name: /Annual report/ }));
  await screen.findByRole("option", { name: user.email });
  edit("Active account", user.id);
  reply({}, 404);
  reply({ ...metadata, resources: [] });
  fireEvent.click(button("Grant access"));
  await screen.findByText("The selected resource is no longer on this page.");
  expect(screen.queryByRole("button", { name: "Grant access" })).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent("no longer available");
});

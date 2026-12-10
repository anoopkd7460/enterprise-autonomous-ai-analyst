// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
} from "@testing-library/react";

import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  DashboardOverview,
} from "@/features/dashboard/dashboard-overview";

import type {
  AuthenticatedUser,
  UserRole,
} from "@/types/auth";

function createUser(
  role: UserRole,
): AuthenticatedUser {
  return {
    id: "dashboard-test-user",
    email: `${role}@example.invalid`,
    is_active: true,
    role,
  };
}

afterEach(cleanup);

describe("DashboardOverview", () => {

  it("renders the executive dashboard", () => {
    render(
      <DashboardOverview
        user={createUser("admin")}
        health="healthy"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "See beyond the numbers.",
      }),
    ).toBeInTheDocument();
  });

  it.each([
    ["admin", "4 / 4"],
    ["analyst", "2 / 4"],
    ["viewer", "1 / 4"],
  ] as const)(
    "displays actual role permissions for %s",
    (role, count) => {
      render(
        <DashboardOverview
          user={createUser(role)}
          health="healthy"
        />,
      );

      expect(
        screen.getByText(count, {
          exact: true,
        }),
      ).toBeInTheDocument();
    },
  );

  it("shows administration modules for admins", () => {
    render(
      <DashboardOverview
        user={createUser("admin")}
        health="healthy"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "User management",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Resource management",
      }),
    ).toBeInTheDocument();
  });

  it("hides administration modules for analysts", () => {
    render(
      <DashboardOverview
        user={createUser("analyst")}
        health="healthy"
      />,
    );

    expect(
      screen.queryByRole("heading", {
        name: "User management",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("heading", {
        name: "Resource management",
      }),
    ).not.toBeInTheDocument();
  });

  it("shows the read-only workspace for viewers", () => {
    render(
      <DashboardOverview
        user={createUser("viewer")}
        health="healthy"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Business intelligence viewer",
      }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", {
        name: "AI Analyst",
      }),
    ).not.toBeInTheDocument();
  });

  it("displays operational backend status", () => {
    render(
      <DashboardOverview
        user={createUser("admin")}
        health="healthy"
      />,
    );

    expect(
      screen.getByText("Operational"),
    ).toBeInTheDocument();
  });

  it("reports unavailable backend status", () => {
    render(
      <DashboardOverview
        user={createUser("admin")}
        health="unavailable"
      />,
    );

    expect(
      screen.getByText("Service availability"),
    ).toBeInTheDocument();

    expect(
      screen.getAllByText(
        /unavailable/i,
      ).length,
    ).toBeGreaterThan(0);
  });

  it("links only to implemented workspace routes", () => {
    render(
      <DashboardOverview
        user={createUser("admin")}
        health="healthy"
      />,
    );

    expect(
      screen.getByRole("link", {
        name: "Open AI Analyst Studio",
      }),
    ).toHaveAttribute("href", "/analysis");

    const links = screen.getAllByRole("link");

    expect(
      links.some(
        (link) =>
          link.getAttribute("href") === "/documents",
      ),
    ).toBe(true);


    expect(
      links.some(
        (link) =>
          link.getAttribute("href") === "/datasets",
      ),
    ).toBe(true);


    expect(links.map(link => link.getAttribute("href"))).toEqual(
      expect.arrayContaining(["/users", "/resources"]),
    );

    for (const link of links) {
      expect([
        "/analysis",
        "/datasets",
        "/documents",
        "/analytics",
        "/users",
        "/resources",
      ]).toContain(
        link.getAttribute("href"),
      );
    }
  });

});

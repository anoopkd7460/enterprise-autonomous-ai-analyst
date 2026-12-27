// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock(
  "next/navigation",
  () => ({
    usePathname: () => "/dashboard",
  }),
);

import {
  AdminNavigation,
} from "@/components/layout/admin-navigation";

afterEach(cleanup);

function openMenu() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Administration",
    }),
  );
}

describe("AdminNavigation", () => {
  it("renders the administration button for admins", () => {
    render(<AdminNavigation role="admin" />);

    expect(
      screen.getByRole("button", {
        name: "Administration",
      }),
    ).toBeInTheDocument();
  });

  it.each(["analyst", "viewer"] as const)(
    "does not render administration for %s",
    (role) => {
      const { container } = render(
        <AdminNavigation role={role} />,
      );

      expect(container).toBeEmptyDOMElement();
    },
  );

  it("opens the architecture navigation link", () => {
    render(<AdminNavigation role="admin" />);

    openMenu();

    expect(
      screen.getByRole("link", {
        name: "System architecture",
      }),
    ).toHaveAttribute(
      "href",
      "/admin/architecture",
    );
  });

  it.each([false, true])("links to both management pages (mobile: %s)", mobile => {
    render(<AdminNavigation role="admin" mobile={mobile} />);
    openMenu();
    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.getByRole("link", { name: "User management" }))
      .toHaveAttribute("href", "/users");
    expect(screen.getByRole("link", { name: "Resource management" }))
      .toHaveAttribute("href", "/resources");
  });

  it("closes the menu on Escape", () => {
    render(<AdminNavigation role="admin" />);

    openMenu();

    fireEvent.keyDown(
      document,
      { key: "Escape" },
    );

    expect(
      screen.queryByRole("link", {
        name: "System architecture",
      }),
    ).not.toBeInTheDocument();
  });

  it("closes the menu after outside interaction", () => {
    render(<AdminNavigation role="admin" />);

    openMenu();

    fireEvent.pointerDown(document.body);

    expect(
      screen.queryByRole("link", {
        name: "System architecture",
      }),
    ).not.toBeInTheDocument();
  });

  it("supports mobile administration navigation", () => {
    render(
      <AdminNavigation
        role="admin"
        mobile
      />,
    );

    openMenu();

    expect(
      screen.getByRole("link", {
        name: "System architecture",
      }),
    ).toBeInTheDocument();
  });
});

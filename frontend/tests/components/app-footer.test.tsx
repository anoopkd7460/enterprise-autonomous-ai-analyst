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

import {
  AppFooter,
} from "@/components/layout/app-footer";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppFooter", () => {
  it("renders the compact footer by default", () => {
    render(<AppFooter />);

    expect(
      screen.getByRole("button", {
        name: "Platform & resources",
      }),
    ).toBeInTheDocument();
  });

  it("renders all six editorial groups", () => {
    render(<AppFooter variant="full" />);

    for (const title of [
      "Intelligence",
      "Data & knowledge",
      "Infrastructure",
      "Governance",
      "Engineering",
      "Project",
    ]) {
      expect(
        screen.getByRole("heading", {
          name: title,
        }),
      ).toBeInTheDocument();
    }
  });

  it("links to the actual project repository", () => {
    render(<AppFooter variant="full" />);

    expect(
      screen.getByRole("link", {
        name: /GitHub Repository/i,
      }),
    ).toHaveAttribute(
      "href",
      "https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst",
    );
  });

  it("links to the developer LinkedIn profile", () => {
    render(<AppFooter variant="full" />);

    expect(
      screen.getByRole("link", {
        name: "Developer LinkedIn profile",
      }),
    ).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/anoop-dwivedi/",
    );
  });

  it("does not create broken links to unfinished modules", () => {
    render(<AppFooter variant="full" />);

    expect(
      screen.queryByRole("link", {
        name: "AI Analyst",
      }),
    ).not.toBeInTheDocument();
  });

  it("opens the resources dialog on request", () => {
    const { container } = render(<AppFooter />);

    const dialog = container.querySelector("dialog");

    expect(dialog).not.toBeNull();

    const open = vi.fn();

    Object.defineProperty(dialog, "showModal", {
      configurable: true,
      value: open,
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Platform & resources",
      }),
    );

    expect(open).toHaveBeenCalledOnce();
  });

  it("closes the resources dialog on request", () => {
    const { container } = render(<AppFooter />);

    const dialog = container.querySelector("dialog");

    expect(dialog).not.toBeNull();

    const close = vi.fn();

    Object.defineProperty(dialog, "close", {
      configurable: true,
      value: close,
    });

    const closeButton = container.querySelector(
      'button[aria-label="Close platform resources"]',
    );

    expect(closeButton).not.toBeNull();

    fireEvent.click(closeButton!);

    expect(close).toHaveBeenCalledOnce();
  });

  it("protects external links opened in a new tab", () => {
    render(<AppFooter variant="full" />);

    const externalLinks = screen
      .getAllByRole("link")
      .filter(
        (link) =>
          link.getAttribute("target") === "_blank",
      );

    expect(externalLinks.length).toBeGreaterThan(0);

    for (const link of externalLinks) {
      expect(link).toHaveAttribute(
        "rel",
        "noopener noreferrer",
      );
    }
  });
});

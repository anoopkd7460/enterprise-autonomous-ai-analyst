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
      screen.getByRole("contentinfo"),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Enterprise Autonomous AI Analyst/i),
    ).toBeInTheDocument();
  });

  it("renders all six editorial groups", () => {
    render(<AppFooter variant="full" />);

    for (const title of [
      "Intelligence",
      "Data & knowledge",
      "Workspace",
      "Governance",
      "Business value",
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

  it("does not expose an expandable resources button", () => {
    render(<AppFooter />);

    expect(
      screen.queryByRole("button", {
        name: "Platform & resources",
      }),
    ).not.toBeInTheDocument();
  });

  it("does not mount a dialog in the compact footer", () => {
    const { container } = render(<AppFooter />);

    expect(
      container.querySelector("dialog"),
    ).toBeNull();

    expect(
      screen.getByRole("link", {
        name: "Developer GitHub profile",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Developer LinkedIn profile",
      }),
    ).toBeInTheDocument();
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

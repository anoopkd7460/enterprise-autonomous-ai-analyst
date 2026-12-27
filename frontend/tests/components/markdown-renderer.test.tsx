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
  MarkdownRenderer,
} from "@/components/shared/markdown-renderer";

afterEach(cleanup);

describe("MarkdownRenderer", () => {
  it("renders plain business text", () => {
    render(
      <MarkdownRenderer
        content="Revenue increased."
      />,
    );

    expect(
      screen.getByText("Revenue increased."),
    ).toBeInTheDocument();
  });

  it("renders bold key insights without literal Markdown markers", () => {
    render(
      <MarkdownRenderer
        content="**Key Insight:**"
      />,
    );

    const insight =
      screen.getByText("Key Insight:");

    expect(insight.tagName).toBe("STRONG");

    expect(
      screen.queryByText("**Key Insight:**"),
    ).not.toBeInTheDocument();
  });

  it("renders formatted headings", () => {
    render(
      <MarkdownRenderer
        content="## Revenue Analysis"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Revenue Analysis",
        level: 2,
      }),
    ).toBeInTheDocument();
  });

  it("renders bullet points", () => {
    render(
      <MarkdownRenderer
        content={"- North region\n- South region"}
      />,
    );

    expect(
      screen.getByRole("list"),
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("listitem"),
    ).toHaveLength(2);
  });

  it("renders numbered recommendations", () => {
    const { container } = render(
      <MarkdownRenderer
        content={"1. Review revenue\n2. Reduce costs"}
      />,
    );

    expect(
      container.querySelector("ol"),
    ).not.toBeNull();

    expect(
      screen.getAllByRole("listitem"),
    ).toHaveLength(2);
  });

  it("renders business data tables", () => {
    render(
      <MarkdownRenderer
        content={
          "| Region | Revenue |\n" +
          "| --- | --- |\n" +
          "| North | 1500 |"
        }
      />,
    );

    expect(
      screen.getByRole("table"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("columnheader", {
        name: "Revenue",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("cell", {
        name: "1500",
      }),
    ).toBeInTheDocument();
  });

  it("renders technical column names as inline code", () => {
    render(
      <MarkdownRenderer
        content="Analyze `insurance_premium_category`."
      />,
    );

    expect(
      screen.getByText(
        "insurance_premium_category",
      ).tagName,
    ).toBe("CODE");
  });

  it("renders fenced code as non-executable text", () => {
    const content =
      "```text\nSample business data\n```";

    const { container } = render(
      <MarkdownRenderer content={content} />,
    );

    expect(
      container.querySelector("pre code"),
    ).toHaveTextContent("Sample business data");
  });

  it("does not create executable HTML elements", () => {
    const content =
      '<img src=x onerror="alert(1)">';

    const { container } = render(
      <MarkdownRenderer content={content} />,
    );

    expect(
      container.querySelector("img"),
    ).toBeNull();
  });

  it("does not create script elements", () => {
    const { container } = render(
      <MarkdownRenderer
        content="<script>alert(1)</script>"
      />,
    );

    expect(
      container.querySelector("script"),
    ).toBeNull();
  });

  it("blocks remote Markdown images", () => {
    const { container } = render(
      <MarkdownRenderer
        content="![External image](https://example.com/image.png)"
      />,
    );

    expect(
      container.querySelector("img"),
    ).toBeNull();
  });

  it("renders external link labels without clickable URLs", () => {
    render(
      <MarkdownRenderer
        content="[External website](https://example.com)"
      />,
    );

    expect(
      screen.getByText("External website"),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("link"),
    ).not.toBeInTheDocument();
  });
});

// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
} from "@testing-library/react";

import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  AppFooter,
} from "@/components/layout/app-footer";

import {
  LandingPage,
} from "@/features/landing/landing-page";

import {
  DashboardOverview,
} from "@/features/dashboard/dashboard-overview";

const internalTerms =
  /FastAPI|PostgreSQL|ChromaDB|LangChain|LangGraph|Text-to-SQL|Hybrid RAG|Agentic workflows|JWT authentication|Next\.js|Redis/i;

afterEach(cleanup);

describe("shared information boundaries", () => {
  it("removes technical infrastructure names from the full footer", () => {
    const { container } = render(
      <AppFooter variant="full" />,
    );

    expect(
      container.textContent,
    ).not.toMatch(internalTerms);
  });

  it("removes technical infrastructure names from the compact footer", () => {
    const { container } = render(
      <AppFooter />,
    );

    expect(
      container.textContent,
    ).not.toMatch(internalTerms);
  });

  it("does not expose architecture details on the public landing page", () => {
    const { container } = render(
      <LandingPage />,
    );

    expect(
      container.textContent,
    ).not.toMatch(internalTerms);
  });

  it.each(["analyst", "viewer"] as const)(
    "does not expose technical infrastructure in the %s dashboard",
    (role) => {
      const { container } = render(
        <DashboardOverview
          user={{
            id: "test-user",
            email: `${role}@example.invalid`,
            is_active: true,
            role,
          }}
          health="healthy"
        />,
      );

      expect(
        container.textContent,
      ).not.toMatch(internalTerms);
    },
  );
});

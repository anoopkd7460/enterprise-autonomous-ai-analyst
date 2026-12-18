import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import {
  projectAnalysisChart,
} from "@/lib/chart-projection";

import {
  adaptPlotlyChart,
} from "@/features/visualizations/lib/plotly-chart-adapter";

function createFigure() {
  return {
    data: [{
      type: "bar",
      orientation: "v",
      x: ["North", "South", "West"],
      y: [50000, 30000, 40000],
      name: "Revenue",
    }],
    layout: {
      title: { text: "Revenue by Region" },
      xaxis: { title: { text: "Region" } },
      yaxis: { title: { text: "Revenue" } },
    },
  };
}

describe("Analysis chart projection", () => {
  it("preserves an absent chart", () => {
    expect(projectAnalysisChart(null))
      .toBeNull();
  });

  it("handles an undefined chart", () => {
    expect(projectAnalysisChart(undefined))
      .toEqual({ data: [] });
  });

  it("preserves valid chart information", () => {
    const figure = createFigure();

    expect(
      adaptPlotlyChart(projectAnalysisChart(figure)),
    ).toEqual(adaptPlotlyChart(figure));
  });

  it("does not mutate the input", () => {
    const figure = createFigure();
    const original = structuredClone(figure);

    projectAnalysisChart(figure);

    expect(figure).toEqual(original);
  });

  it("returns an allowlisted chart structure", () => {
    expect(
      projectAnalysisChart(createFigure()),
    ).toEqual(createFigure());
  });

  it("removes unexpected top-level metadata", () => {
    const figure = {
      ...createFigure(),
      access_token: "private-token",
      internal_path: "/private/path",
    };

    expect(projectAnalysisChart(figure))
      .toEqual(createFigure());
  });

  it("removes unexpected trace metadata", () => {
    const figure = createFigure();

    const payload = {
      ...figure,
      data: [{
        ...figure.data[0],
        customdata: ["private-data"],
        hovertemplate: "unexpected-template",
        meta: { secret: "private" },
      }],
    };

    expect(projectAnalysisChart(payload))
      .toEqual(figure);
  });

  it("removes unnecessary layout templates", () => {
    const figure = createFigure();

    const payload = {
      ...figure,
      layout: {
        ...figure.layout,
        template: {
          private_metadata: "unexpected",
        },
        images: [{
          source: "https://example.invalid/image",
        }],
      },
    };

    expect(projectAnalysisChart(payload))
      .toEqual(figure);
  });

  it("preserves missing observations", () => {
    const figure = createFigure();

    const payload = {
      ...figure,
      data: [{
        ...figure.data[0],
        y: [100, null, 300],
      }],
    };

    expect(
      adaptPlotlyChart(
        projectAnalysisChart(payload),
      ),
    ).toEqual(adaptPlotlyChart(payload));
  });

  it("preserves negative and zero values", () => {
    const figure = createFigure();

    figure.data[0].y = [-100, 0, 300];

    expect(
      adaptPlotlyChart(
        projectAnalysisChart(figure),
      ),
    ).toEqual(adaptPlotlyChart(figure));
  });

  it("preserves duplicate labels", () => {
    const figure = createFigure();

    figure.data[0].x = [
      "North",
      "North",
      "West",
    ];

    expect(
      adaptPlotlyChart(
        projectAnalysisChart(figure),
      ),
    ).toEqual(adaptPlotlyChart(figure));
  });

  it("decodes binary data before projection", () => {
    const figure = createFigure();

    const result = projectAnalysisChart({
      ...figure,
      data: [{
        ...figure.data[0],
        y: {
          dtype: "i1",
          bdata: "AQID",
        },
      }],
    });

    expect(result).toMatchObject({
      data: [{
        y: [1, 2, 3],
      }],
    });
  });

  it("preserves empty chart status", () => {
    const result = projectAnalysisChart({
      data: [],
    });

    expect(result).toEqual({ data: [] });

    expect(adaptPlotlyChart(result).status)
      .toBe("empty");
  });

  it("preserves unsupported chart status", () => {
    const result = projectAnalysisChart({
      data: [{
        type: "pie",
        private_metadata: "secret",
      }],
    });

    expect(result).toEqual({
      data: [{ type: "unsupported" }],
    });

    expect(adaptPlotlyChart(result).status)
      .toBe("unsupported");
  });

  it("preserves invalid chart status", () => {
    const result = projectAnalysisChart({
      data: "invalid",
      private_metadata: "secret",
    });

    expect(result).toEqual({});

    expect(adaptPlotlyChart(result).status)
      .toBe("invalid");
  });

  it.each([
    "invalid",
    42,
    true,
  ])(
    "safely handles primitive chart payloads %s",
    (value) => {
      expect(projectAnalysisChart(value))
        .toEqual({});
    },
  );

  it("safely handles array-shaped chart payloads", () => {
    expect(projectAnalysisChart([]))
      .toEqual({});
  });

  it.each([
    "regional-revenue.json",
    "revenue-trend.json",
  ])(
    "preserves backend-generated chart %s",
    (filename) => {
      const figure = JSON.parse(
        readFileSync(
          `tests/fixtures/plotly/${filename}`,
          "utf-8",
        ),
      );

      const projected =
        projectAnalysisChart(figure);

      expect(
        adaptPlotlyChart(projected),
      ).toEqual(adaptPlotlyChart(figure));

      expect(projected).not.toBeNull();
    },
  );

  it("supports repeated projection", () => {
    const projected = projectAnalysisChart(
      createFigure(),
    );

    expect(
      projectAnalysisChart(projected),
    ).toEqual(projected);
  });
});

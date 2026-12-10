export type ChartKind =
  | "bar"
  | "line";

export type ChartLabel =
  | string
  | number;

export interface ChartPoint {
  label: ChartLabel;
  value: number | null;
}

export interface ChartModel {
  kind: ChartKind;
  title: string;
  xAxisLabel: string;
  yAxisLabel: string;
  seriesName: string;
  points: ChartPoint[];
}

export type ChartAdaptationResult =
  | {
      status: "ready";
      chart: ChartModel;
    }
  | {
      status: "empty";
      message: string;
    }
  | {
      status: "unsupported";
      message: string;
    }
  | {
      status: "invalid";
      message: string;
    };

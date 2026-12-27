
export interface DatasetMetadata {
  filename: string | null;
  rows: number | null;
  columns: number | null;
  numeric_columns: number | null;
  missing_values: number | null;
}

export interface AnalysisResponse {
  question: string;
  answer: string;
  chart: Record<string, unknown> | null;
  dataset_metadata: DatasetMetadata | null;
}

export interface AnalysisInput {
  source_id?: string;
  question: string;
  file?: File;
}

export type AnalysisStatus =
  | "idle"
  | "running"
  | "success"
  | "error";

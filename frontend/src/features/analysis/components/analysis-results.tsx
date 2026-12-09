"use client";

import { MarkdownRenderer } from "@/components/shared/markdown-renderer";

import {
  useState,
} from "react";

import {
  AlertCircle,
  ChartNoAxesCombined,
  Check,
  Copy,
  LoaderCircle,
  Sparkles,
} from "lucide-react";

import {
  DatasetSummary,
} from "@/features/analysis/components/dataset-summary";

import type {
  AnalysisResponse,
  AnalysisStatus,
} from "@/types/analysis";

interface AnalysisResultsProps {
  status: AnalysisStatus;
  result: AnalysisResponse | null;
  error: string;
  onReset: () => void;
}

export function AnalysisResults({
  status,
  result,
  error,
  onReset,
}: AnalysisResultsProps) {
  const [copyStatus, setCopyStatus] =
    useState<"idle" | "copied" | "error">(
      "idle",
    );

  async function copyAnswer() {
    if (!result) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        result.answer,
      );

      setCopyStatus("copied");

    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <section
      aria-label="Analysis results"
      aria-busy={status === "running"}
      className="editorial-card flex min-h-0 min-w-0 flex-col overflow-hidden"
    >

      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4">

        <div className="flex items-center gap-3">

          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <Sparkles className="size-4" />
          </div>

          <div>

            <h2 className="font-heading text-sm font-semibold">
              Business insights
            </h2>

            <p className="mt-1 text-[11px] text-muted-foreground">
              Analysis and recommendations
            </p>

          </div>

        </div>

        {status === "success" && result && (
          <div className="flex items-center gap-2">

            <button
              type="button"
              aria-label="Copy analysis"
              onClick={copyAnswer}
              className="rounded-lg border p-2 text-muted-foreground hover:bg-muted hover:text-primary"
            >
              {copyStatus === "copied" ? (
                <Check className="size-4 text-emerald-600" />
              ) : (
                <Copy className="size-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setCopyStatus("idle");
                onReset();
              }}
              className="rounded-lg border px-3 py-2 text-xs hover:bg-muted"
            >
              Clear
            </button>

          </div>
        )}

      </header>

      <div className="flex-1 p-5">

        {status === "idle" && (
          <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-xl bg-background p-6 text-center">

            <div className="flex size-16 items-center justify-center rounded-2xl bg-secondary text-primary">
              <ChartNoAxesCombined className="size-8" />
            </div>

            <h3 className="font-heading text-lg font-semibold">
              Discover your next insight
            </h3>

            <p className="max-w-sm text-sm leading-6 text-muted-foreground">
              Submit a business question to generate
              analytical insights and actionable
              recommendations.
            </p>

          </div>
        )}

        {status === "running" && (
          <div
            role="status"
            className="flex min-h-64 flex-col items-center justify-center gap-4 text-center"
          >

            <LoaderCircle className="size-9 animate-spin text-primary" />

            <h3 className="font-heading font-semibold">
              Analyzing your question
            </h3>

            <p className="max-w-sm text-xs leading-6 text-muted-foreground">
              Your request is being processed using
              authorized information.
            </p>

          </div>
        )}

        {status === "error" && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-900"
          >

            <div className="flex items-center gap-2">

              <AlertCircle className="size-5" />

              <h3 className="font-heading font-semibold">
                Analysis unsuccessful
              </h3>

            </div>

            <p className="mt-3 text-sm leading-6">
              {error}
            </p>

            <button
              type="button"
              onClick={onReset}
              className="mt-4 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium"
            >
              Dismiss
            </button>

          </div>
        )}

        {status === "success" && result && (
          <div className="space-y-5">

            <div className="rounded-xl bg-secondary p-4">

              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Your question
              </p>

              <p className="mt-2 break-words text-sm font-medium">
                {result.question}
              </p>

            </div>

            {copyStatus === "copied" && (
              <p
                role="status"
                className="text-xs text-emerald-700"
              >
                Analysis copied.
              </p>
            )}

            {copyStatus === "error" && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                Unable to copy the analysis.
              </p>
            )}

            <article>

              <h3 className="mb-3 font-heading font-semibold">
                Analysis
              </h3>

              <MarkdownRenderer content={result.answer} />

            </article>

            {result.dataset_metadata && (
              <DatasetSummary
                metadata={result.dataset_metadata}
              />
            )}

            {result.chart && (
              <div className="flex items-center gap-3 rounded-xl border bg-background p-4">

                <ChartNoAxesCombined className="size-5 shrink-0 text-primary" />

                <p className="text-xs leading-5 text-muted-foreground">
                  Visualization data was returned.
                  Interactive chart rendering will be
                  available after visualization integration.
                </p>

              </div>
            )}

          </div>
        )}

      </div>

      <footer className="shrink-0 border-t px-5 py-3">

        <p className="text-[11px] leading-5 text-muted-foreground">
          AI-generated insights should be reviewed
          before making business decisions.
        </p>

      </footer>

    </section>
  );
}
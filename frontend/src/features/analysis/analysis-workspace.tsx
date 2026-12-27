"use client";
import { useState } from "react";
import { SourcePicker } from "@/features/admin/business-sources";

import {
  AnalysisForm,
} from "@/features/analysis/components/analysis-form";

import {
  AnalysisResults,
} from "@/features/analysis/components/analysis-results";

import {
  useAnalysis,
} from "@/features/analysis/hooks/use-analysis";

export function AnalysisWorkspace() {
  const [source, setSource] = useState("");
  const {
    status,
    result,
    error,
    submit,
    reset,
    isRunning,
  } = useAnalysis();

  return (
    <main className="workspace-container flex flex-col gap-4 py-5  ">

      <header className="shrink-0">

        <p className="section-eyebrow">
          Business intelligence / Analyst Studio
        </p>

        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
          Ask. Analyze. Discover.
        </h1>

        <p className="mt-2 text-xs leading-5 text-muted-foreground sm:text-sm">
          Explore business data and discover
          actionable analytical insights.
        </p>

      </header>
      <SourcePicker value={source} disabled={isRunning} change={id => { reset(); setSource(id); }} />

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.4fr)]">

        <div className="min-h-0 min-w-0 ">

          <AnalysisForm
            isRunning={isRunning}
            onSubmit={input => submit(source ? { ...input, source_id: source } : input)}
          />

        </div>

        <AnalysisResults
          key={result ? "result" : status}
          status={status}
          result={result}
          error={error}
          onReset={reset}
        />

      </div>

    </main>
  );
}
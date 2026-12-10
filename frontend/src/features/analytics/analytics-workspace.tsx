"use client";

import { useRef, useState } from "react";

import {
  ChartNoAxesCombined,
  Database,
  LoaderCircle,
} from "lucide-react";

import {
  FileUpload,
} from "@/components/shared/file-upload";

import {
  DatasetOverview,
} from "@/features/datasets/components/dataset-overview";

import {
  useDatasetProfile,
} from "@/features/datasets/hooks/use-dataset-profile";

import {
  AnalyticsResults,
} from "@/features/analytics/components/analytics-results";

import {
  ANALYTICS_AGGREGATIONS,
  isAnalyticsConfiguration,
} from "@/lib/analytics-validation";

import {
  runDatasetAnalytics,
} from "@/services/analytics-service";

import { ApiError } from "@/services/api-client";

import type {
  AnalyticsOperation,
  AnalyticsAggregation,
  AnalyticsFrequency,
  AnalyticsConfiguration,
  AnalyticsResponse,
} from "@/types/analytics";

const operations = [
  { value: "group_by", label: "Group by metric" },
  { value: "top_n", label: "Top N analysis" },
  { value: "trend", label: "Trend analysis" },
  { value: "statistics", label: "Descriptive statistics" },
  { value: "correlation", label: "Correlation analysis" },
] as const;

const inputClass =
  "mt-2 w-full min-w-0 rounded-xl border bg-background px-3 py-2.5 text-sm text-foreground disabled:opacity-50";

const buttonClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export function AnalyticsWorkspace() {
  const {
    file,
    profile,
    error: profileError,
    isRunning: isProfiling,
    selectFile,
    runProfile,
    setError: setProfileError,
  } = useDatasetProfile();

  const [operation, setOperation] =
    useState<AnalyticsOperation>("group_by");

  const [groupColumn, setGroupColumn] = useState("");
  const [metricColumn, setMetricColumn] = useState("");
  const [periodColumn, setPeriodColumn] = useState("");

  const [aggregation, setAggregation] =
    useState<AnalyticsAggregation>("sum");

  const [frequency, setFrequency] =
    useState<AnalyticsFrequency>("month");

  const [topN, setTopN] = useState("10");

  const [result, setResult] =
    useState<AnalyticsResponse | null>(null);

  const [error, setError] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const pending = useRef(false);

  const busy = isProfiling || isAnalyzing;

  const columns = profile?.column_profiles ?? [];

  const numericColumns = columns.filter(
    (column) => column.category === "numeric",
  );

  const groupColumns = columns.filter(
    (column) => column.name !== metricColumn,
  );

  const dateColumns = columns.filter(
    (column) =>
      column.category === "datetime" ||
      column.category === "categorical",
  );

  const grouped =
    operation === "group_by" ||
    operation === "top_n";

  const usesMetric = operation !== "correlation";

  const usesAggregation =
    grouped || operation === "trend";

  function clearResult() {
    setResult(null);
    setError("");
  }

  function clearConfiguration() {
    setGroupColumn("");
    setMetricColumn("");
    setPeriodColumn("");
    clearResult();
  }

  function changeFile(selected: File | null) {
    if (busy || pending.current) {
      return;
    }

    selectFile(selected);
    clearConfiguration();
  }

  function buildConfiguration(): AnalyticsConfiguration {
    const configuration: AnalyticsConfiguration = {
      operation,
    };

    if (usesMetric) {
      configuration.metric_column = metricColumn;
    }

    if (usesAggregation) {
      configuration.aggregation = aggregation;
    }

    if (grouped) {
      configuration.group_column = groupColumn;
    }

    if (operation === "top_n") {
      configuration.top_n = Number(topN);
    }

    if (operation === "trend") {
      configuration.period_column = periodColumn;
      configuration.frequency = frequency;
    }

    return configuration;
  }

  const configuration = buildConfiguration();

  const validConfiguration =
    isAnalyticsConfiguration(configuration) &&
    (
      !usesMetric ||
      numericColumns.some(
        (column) => column.name === metricColumn,
      )
    ) &&
    (
      !grouped ||
      groupColumns.some(
        (column) => column.name === groupColumn,
      )
    ) &&
    (
      operation !== "trend" ||
      dateColumns.some(
        (column) => column.name === periodColumn,
      )
    ) &&
    (
      operation !== "correlation" ||
      (
        numericColumns.length >= 2 &&
        numericColumns.length <= 30
      )
    );

  async function generateAnalysis() {
    if (
      pending.current ||
      busy ||
      !file ||
      !profile ||
      !validConfiguration
    ) {
      return;
    }

    pending.current = true;
    setIsAnalyzing(true);
    clearResult();

    try {
      const response = await runDatasetAnalytics({
        file,
        configuration: buildConfiguration(),
      });

      setResult(response);

    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 401) {
          window.location.replace("/login");
          return;
        }

        setError(failure.message);
      } else {
        setError(
          "Unable to complete analytics. Please try again.",
        );
      }
    } finally {
      pending.current = false;
      setIsAnalyzing(false);
    }
  }

  return (
    <main className="workspace-container min-w-0 space-y-5 py-5">
      <header>
        <p className="section-eyebrow">
          Business intelligence / Analytics
        </p>

        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Turn data into decisions.
        </h1>

        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Explore business metrics, compare performance
          and discover historical trends through
          deterministic dataset analysis.
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.4fr)]">
        <section className="intelligence-surface min-w-0 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-indigo-200">
              <Database
                aria-hidden="true"
                className="size-5"
              />
            </div>

            <div>
              <h2 className="font-heading text-lg font-semibold">
                Data source
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Select a dataset to explore.
              </p>
            </div>
          </div>

          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();

              if (!busy && !pending.current) {
                clearConfiguration();
                void runProfile();
              }
            }}
          >
            <FileUpload
              kind="dataset"
              appearance="dark"
              file={file}
              disabled={busy}
              onChange={changeFile}
              onError={setProfileError}
            />

            {profileError && (
              <p
                role="alert"
                className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-xs text-red-200"
              >
                {profileError}
              </p>
            )}

            <button
              type="submit"
              disabled={!file || busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-100 px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-white disabled:opacity-50"
            >
              {isProfiling
                ? "Profiling dataset..."
                : "Profile dataset"}
            </button>
          </form>

          <p className="mt-4 text-xs leading-5 text-slate-400">
            Datasets are processed temporarily.
            Excel analysis uses the first worksheet.
          </p>
        </section>

        <DatasetOverview profile={profile} />
      </div>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.6fr)]">
        <section className="editorial-card min-w-0 p-5">
          <h2 className="font-heading text-lg font-semibold">
            Configure analysis
          </h2>

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Choose an operation and its required columns.
            Calculations are performed without an LLM.
          </p>

          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void generateAnalysis();
            }}
          >
            <fieldset
              disabled={!profile || busy}
              className="min-w-0 space-y-4"
            >
              <label className="block text-sm font-medium">
                Analysis type

                <select
                  className={inputClass}
                  value={operation}
                  onChange={(event) => {
                    setOperation(
                      event.target.value as AnalyticsOperation,
                    );

                    clearConfiguration();
                  }}
                >
                  {operations.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              {usesMetric && (
                <label className="block text-sm font-medium">
                  Metric column

                  <select
                    className={inputClass}
                    value={metricColumn}
                    onChange={(event) => {
                      setMetricColumn(event.target.value);

                      if (groupColumn === event.target.value) {
                        setGroupColumn("");
                      }

                      clearResult();
                    }}
                  >
                    <option value="">Select a metric</option>

                    {numericColumns.map((column) => (
                      <option
                        key={column.name}
                        value={column.name}
                      >
                        {column.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {grouped && (
                <label className="block text-sm font-medium">
                  Group by column

                  <select
                    className={inputClass}
                    value={groupColumn}
                    onChange={(event) => {
                      setGroupColumn(event.target.value);
                      clearResult();
                    }}
                  >
                    <option value="">Select a column</option>

                    {groupColumns.map((column) => (
                      <option
                        key={column.name}
                        value={column.name}
                      >
                        {column.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {usesAggregation && (
                <label className="block text-sm font-medium">
                  Aggregation

                  <select
                    className={inputClass}
                    value={aggregation}
                    onChange={(event) => {
                      setAggregation(
                        event.target.value as AnalyticsAggregation,
                      );

                      clearResult();
                    }}
                  >
                    {ANALYTICS_AGGREGATIONS.map((item) => (
                      <option key={item} value={item}>
                        {item.charAt(0).toUpperCase() + item.slice(1)}
                      </option>
                    ))}
                  </select>

                  {aggregation === "count" && (
                    <span className="mt-2 block text-xs text-muted-foreground">
                      Counts valid numerical observations.
                    </span>
                  )}
                </label>
              )}

              {operation === "top_n" && (
                <label className="block text-sm font-medium">
                  Number of groups

                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={topN}
                    className={inputClass}
                    onChange={(event) => {
                      setTopN(event.target.value);
                      clearResult();
                    }}
                  />
                </label>
              )}

              {operation === "trend" && (
                <>
                  <label className="block text-sm font-medium">
                    Date column

                    <select
                      className={inputClass}
                      value={periodColumn}
                      onChange={(event) => {
                        setPeriodColumn(event.target.value);
                        clearResult();
                      }}
                    >
                      <option value="">Select a date column</option>

                      {dateColumns.map((column) => (
                        <option
                          key={column.name}
                          value={column.name}
                        >
                          {column.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm font-medium">
                    Frequency

                    <select
                      className={inputClass}
                      value={frequency}
                      onChange={(event) => {
                        setFrequency(
                          event.target.value as AnalyticsFrequency,
                        );

                        clearResult();
                      }}
                    >
                      <option value="month">Monthly</option>
                      <option value="quarter">Quarterly</option>
                      <option value="year">Yearly</option>
                    </select>
                  </label>

                  <p className="text-xs leading-5 text-muted-foreground">
                    Use ISO-format dates where possible.
                    Dates are grouped into UTC calendar periods.
                  </p>
                </>
              )}

              {operation === "correlation" && (
                <p className="rounded-xl border bg-secondary/40 p-3 text-xs leading-5 text-muted-foreground">
                  Correlation uses all {numericColumns.length}
                  {" "}numerical columns and requires between
                  2 and 30 numerical columns.
                </p>
              )}
            </fieldset>

            {profile && numericColumns.length === 0 && (
              <p className="text-xs text-muted-foreground">
                This dataset contains no eligible numerical columns.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              className={buttonClass}
              disabled={
                !file ||
                !profile ||
                busy ||
                !validConfiguration
              }
            >
              {isAnalyzing && (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              )}

              {isAnalyzing
                ? "Generating analysis..."
                : "Generate analysis"}
            </button>
          </form>
        </section>

        <div className="min-w-0" aria-busy={isAnalyzing}>
          {isAnalyzing ? (
            <section
              role="status"
              className="editorial-card flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-8 animate-spin text-primary"
              />

              <h2 className="font-heading text-lg font-semibold">
                Calculating your results
              </h2>
            </section>
          ) : result ? (
            <div className="min-w-0 space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={clearResult}
                  className="rounded-xl border bg-background px-4 py-2 text-xs font-medium transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  Clear results
                </button>
              </div>

              <AnalyticsResults result={result} />
            </div>
          ) : (
            <section className="editorial-card flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex size-16 items-center justify-center rounded-2xl bg-secondary text-primary">
                <ChartNoAxesCombined
                  aria-hidden="true"
                  className="size-7"
                />
              </div>

              <h2 className="font-heading text-lg font-semibold">
                Explore your business metrics
              </h2>

              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Profile a dataset, configure an analysis
                and generate results to view them here.
              </p>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

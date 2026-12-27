
"use client";

import {
  useState,
} from "react";

import {
  ArrowUpRight,
  Database,
  FileSpreadsheet,
  LoaderCircle,
  RotateCcw,
  Table2,
} from "lucide-react";

import {
  FileUpload,
} from "@/components/shared/file-upload";

import {
  DatasetOverview,
} from "@/features/datasets/components/dataset-overview";

import {
  DatasetPreview,
} from "@/features/datasets/components/dataset-preview";

import {
  ColumnProfiles,
} from "@/features/datasets/components/column-profiles";

import {
  NumericStatistics,
} from "@/features/datasets/components/numeric-statistics";

import {
  CategoricalStatistics,
} from "@/features/datasets/components/categorical-statistics";

import {
  DataQuality,
} from "@/features/datasets/components/data-quality";

import {
  useDatasetProfile,
} from "@/features/datasets/hooks/use-dataset-profile";

import {
  formatFileSize,
} from "@/lib/upload-validation";

const views = [
  {
    id: "preview",
    label: "Data preview",
  },
  {
    id: "columns",
    label: "Column profiles",
  },
  {
    id: "statistics",
    label: "Statistics",
  },
  {
    id: "quality",
    label: "Data quality",
  },
] as const;

type DatasetView =
  (typeof views)[number]["id"];

export function DatasetWorkspace() {

  const {
    file,
    profile,
    status,
    error,
    isRunning,
    selectFile,
    runProfile,
    reset,
    setError,
  } = useDatasetProfile();

  const [activeView, setActiveView] =
    useState<DatasetView>("preview");

  return (
    <main className="workspace-container min-w-0 space-y-5 py-5">

      <header>

        <p className="section-eyebrow">
          Business intelligence / Datasets
        </p>

        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Understand your data.
        </h1>

        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Explore dataset structure, discover
          patterns and identify data quality
          issues before deeper business analysis.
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
                Dataset explorer
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Discover what your data contains.
              </p>

            </div>

          </div>

          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();

              setActiveView("preview");

              void runProfile();
            }}
          >

            <FileUpload
              kind="dataset"
              appearance="dark"
              file={file}
              disabled={isRunning}
              onChange={(selected) => {
                selectFile(selected);

                setActiveView("preview");
              }}
              onError={setError}
            />

            {error && (

              <p
                role="alert"
                className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-xs leading-5 text-red-200"
              >
                {error}
              </p>

            )}

            <button
              type="submit"
              disabled={
                !file || isRunning
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-100 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >

              {isRunning ? (

                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                  Profiling dataset...
                </>

              ) : (

                <>
                  Profile dataset
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-4"
                  />
                </>

              )}

            </button>

          </form>

          <div className="mt-5 border-t border-white/10 pt-4">

            <p className="text-xs leading-5 text-slate-400">
              Your uploaded dataset is processed
              temporarily. It is not saved to a
              permanent dataset library.
            </p>

            <p className="mt-2 text-xs leading-5 text-slate-400">
              Excel profiling uses the first
              worksheet of the uploaded workbook.
            </p>

          </div>

        </section>

        <DatasetOverview
          profile={profile}
        />

      </div>

      {profile && (

        <section className="editorial-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">

          <div className="flex min-w-0 items-center gap-3">

            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">

              <FileSpreadsheet
                aria-hidden="true"
                className="size-5"
              />

            </div>

            <div className="min-w-0">

              <p className="break-words text-sm font-semibold">
                {profile.filename}
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                {formatFileSize(
                  profile.file_size_bytes,
                )}
                {" · Profiling complete"}
              </p>

            </div>

          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => {
              reset();

              setActiveView("preview");
            }}
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium hover:bg-secondary"
          >

            <RotateCcw
              aria-hidden="true"
              className="size-4"
            />

            Clear dataset

          </button>

        </section>

      )}

      <section
        aria-label="Dataset exploration"
        aria-busy={isRunning}
        className="editorial-card min-w-0 p-5 sm:p-6"
      >

        <nav
          aria-label="Dataset result views"
          className="flex flex-wrap gap-2 border-b pb-3"
        >

          {views.map((view) => (

            <button
              key={view.id}
              type="button"
              disabled={isRunning}
              aria-pressed={
                activeView === view.id
              }
              onClick={() => {
                setActiveView(view.id);
              }}
              className={[
                "rounded-lg px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50",
                activeView === view.id
                  ? "bg-secondary text-primary"
                  : "text-muted-foreground hover:bg-background",
              ].join(" ")}
            >

              {view.label}

            </button>

          ))}

        </nav>

        <div className="mt-5">

          {isRunning ? (

            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3 px-4 text-center"
            >

              <LoaderCircle
                aria-hidden="true"
                className="size-8 animate-spin text-primary"
              />

              <h3 className="font-heading text-lg font-semibold">
                Understanding your dataset
              </h3>

              <p className="max-w-md text-sm leading-6 text-muted-foreground">
                Calculating statistics,
                inspecting data quality and
                preparing the preview.
              </p>

            </div>

          ) : profile ? (

            <>

              {activeView === "preview" && (

                <DatasetPreview
                  profile={profile}
                />

              )}

              {activeView === "columns" && (

                <ColumnProfiles
                  columns={
                    profile.column_profiles
                  }
                />

              )}

              {activeView === "statistics" && (

                <div className="min-w-0 space-y-8">

                  <NumericStatistics
                    statistics={
                      profile.numeric_summary
                    }
                  />

                  <CategoricalStatistics
                    statistics={
                      profile.categorical_summary
                    }
                  />

                </div>

              )}

              {activeView === "quality" && (

                <DataQuality
                  profile={profile}
                />

              )}

            </>

          ) : (

            <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-4 text-center">

              <div className="flex size-16 items-center justify-center rounded-2xl bg-secondary text-primary">

                <Table2
                  aria-hidden="true"
                  className="size-7"
                />

              </div>

              <h3 className="font-heading text-lg font-semibold">
                {status === "error"
                  ? "Dataset profiling unsuccessful"
                  : "Explore your dataset"}
              </h3>

              <p className="max-w-md text-sm leading-6 text-muted-foreground">
                {status === "error"
                  ? "Review the error and try again with a supported dataset."
                  : "Upload and profile a dataset to explore records, column characteristics and data quality."}
              </p>

            </div>

          )}

        </div>

      </section>

    </main>
  );
}

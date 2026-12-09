"use client";

import {
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import {
  ArrowUpRight,
  LoaderCircle,
  Sparkles,
} from "lucide-react";

import {
  DatasetAttachment,
} from "@/features/analysis/components/dataset-attachment";

import {
  MAX_QUESTION_LENGTH,
  validateQuestion,
  validateDatasetFile,
} from "@/lib/analysis-validation";

import type {
  AnalysisInput,
} from "@/types/analysis";

interface AnalysisFormProps {
  isRunning: boolean;
  onSubmit: (
    input: AnalysisInput,
  ) => Promise<void>;
}

const suggestions = [
  "Summarize regional sales performance.",
  "Identify the top-performing products.",
  "Analyze revenue trends across regions.",
];

export function AnalysisForm({
  isRunning,
  onSubmit,
}: AnalysisFormProps) {
  const [question, setQuestion] =
    useState("");

  const [file, setFile] =
    useState<File | null>(null);

  const [validationError, setValidationError] =
    useState("");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (isRunning) {
      return;
    }

    const error =
      validateQuestion(question) ||
      (file
        ? validateDatasetFile(file)
        : null);

    if (error) {
      setValidationError(error);
      return;
    }

    setValidationError("");

    await onSubmit({
      question: question.trim(),
      file: file ?? undefined,
    });
  }

  return (
    <section className="intelligence-surface min-w-0 p-5 sm:p-6">

      <div className="flex items-center gap-3">

        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-indigo-200">

          <Sparkles className="size-5" />

        </div>

        <div>

          <h2 className="font-heading text-lg font-semibold">
            Ask your analyst
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Turn business questions into insights.
          </p>

        </div>

      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-4"
      >

        <div>

          <label
            htmlFor="business-question"
            className="mb-2 block text-xs font-medium text-slate-200"
          >
            Business question
          </label>

          <textarea
            id="business-question"
            value={question}
            maxLength={MAX_QUESTION_LENGTH}
            disabled={isRunning}
            onChange={(event) => {
              setQuestion(event.target.value);
              setValidationError("");
            }}
            placeholder="What would you like to discover about your business data?"
            className="min-h-28 w-full resize-y rounded-xl border border-white/15 bg-white/5 p-3 text-sm leading-6 text-white outline-none placeholder:text-slate-400 focus:border-indigo-300 disabled:opacity-60"
          />

          <p className="mt-1 text-right text-[11px] text-slate-400">
            {question.length} / {MAX_QUESTION_LENGTH}
          </p>

        </div>

        <DatasetAttachment
          file={file}
          disabled={isRunning}
          onChange={setFile}
          onError={setValidationError}
        />

        {validationError && (
          <p
            role="alert"
            className="rounded-lg border border-red-400/20 bg-red-500/10 p-3 text-xs text-red-200"
          >
            {validationError}
          </p>
        )}

        <button
          type="submit"
          disabled={
            isRunning ||
            question.trim().length < 3
          }
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-100 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >

          {isRunning ? (
            <>
              <LoaderCircle className="size-4 animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              Run analysis
              <ArrowUpRight className="size-4" />
            </>
          )}

        </button>

      </form>

      <div className="mt-6 border-t border-white/10 pt-4">

        <p className="mb-3 text-xs font-medium text-indigo-200">
          Suggested questions
        </p>

        <div className="space-y-1">

          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={isRunning}
              onClick={() => {
                setQuestion(suggestion);
                setValidationError("");
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-xs leading-5 text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-50"
            >
              {suggestion}

              <ArrowUpRight className="size-3.5 shrink-0 text-indigo-200" />

            </button>
          ))}

        </div>

      </div>

    </section>
  );
}
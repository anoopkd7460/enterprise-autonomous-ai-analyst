"use client";

import {
  useRef,
  useState,
} from "react";

import {
  runAnalysis,
} from "@/services/analysis-service";

import {
  ApiError,
} from "@/services/api-client";

import type {
  AnalysisInput,
  AnalysisResponse,
  AnalysisStatus,
} from "@/types/analysis";

export function useAnalysis() {
  const [status, setStatus] =
    useState<AnalysisStatus>("idle");

  const [result, setResult] =
    useState<AnalysisResponse | null>(null);

  const [error, setError] =
    useState("");

  const pendingRef = useRef(false);

  async function submit(
    input: AnalysisInput,
  ): Promise<void> {
    if (pendingRef.current) {
      return;
    }

    pendingRef.current = true;

    setStatus("running");
    setError("");
    setResult(null);

    try {
      const response =
        await runAnalysis(input);

      setResult(response);
      setStatus("success");

    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status === 401
      ) {
        window.location.replace("/login");
        return;
      }

      setError(
        cause instanceof ApiError
          ? cause.message
          : "Unable to complete the analysis. Please try again.",
      );

      setStatus("error");

    } finally {
      pendingRef.current = false;
    }
  }

  function reset() {
    if (pendingRef.current) {
      return;
    }

    setStatus("idle");
    setResult(null);
    setError("");
  }

  return {
    status,
    result,
    error,
    submit,
    reset,
    isRunning: status === "running",
  };
}
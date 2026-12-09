
"use client";

import {
  useRef,
  useState,
} from "react";

import {
  uploadDatasetForProfiling,
} from "@/services/dataset-service";

import {
  ApiError,
} from "@/services/api-client";

import {
  validateUploadFile,
} from "@/lib/upload-validation";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

type ProfileStatus =
  | "idle"
  | "running"
  | "success"
  | "error";

export function useDatasetProfile() {
  const [file, setFile] =
    useState<File | null>(null);

  const [profile, setProfile] =
    useState<DatasetProfileResponse | null>(
      null,
    );

  const [status, setStatus] =
    useState<ProfileStatus>("idle");

  const [error, setError] =
    useState("");

  const pendingRef = useRef(false);

  const isRunning =
    status === "running";

  function selectFile(
    selected: File | null,
  ) {
    if (pendingRef.current) {
      return;
    }

    if (selected) {
      const validationError =
        validateUploadFile(
          selected,
          "dataset",
        );

      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setFile(selected);
    setProfile(null);
    setError("");
    setStatus("idle");
  }

  async function runProfile() {
    if (
      pendingRef.current ||
      !file
    ) {
      return;
    }

    const validationError =
      validateUploadFile(
        file,
        "dataset",
      );

    if (validationError) {
      setError(validationError);
      setStatus("error");
      return;
    }

    pendingRef.current = true;

    setStatus("running");
    setProfile(null);
    setError("");

    try {
      const response =
        await uploadDatasetForProfiling(
          file,
        );

      setProfile(response);

      setStatus("success");

    } catch (failure) {
      setStatus("error");

      if (failure instanceof ApiError) {

        if (failure.status === 401) {

          window.location.replace(
            "/login",
          );

          return;
        }

        setError(
          failure.message,
        );

      } else {

        setError(
          "Unable to profile the dataset. Please try again.",
        );

      }

    } finally {

      pendingRef.current = false;

    }
  }

  function reset() {
    if (pendingRef.current) {
      return;
    }

    setFile(null);
    setProfile(null);
    setStatus("idle");
    setError("");
  }

  return {
    file,
    profile,
    status,
    error,
    isRunning,
    selectFile,
    runProfile,
    reset,
    setError,
  };
}

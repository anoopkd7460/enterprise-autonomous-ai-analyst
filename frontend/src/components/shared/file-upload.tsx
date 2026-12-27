
"use client";

import {
  useId,
  useRef,
  useState,
} from "react";

import {
  FileText,
  UploadCloud,
  X,
} from "lucide-react";

import {
  formatFileSize,
  getAllowedExtensions,
  validateUploadFile,
  type UploadKind,
} from "@/lib/upload-validation";

interface FileUploadProps {
  kind: UploadKind;
  file: File | null;
  disabled?: boolean;
  appearance?: "light" | "dark";
  onChange: (file: File | null) => void;
  onError: (message: string) => void;
}

export function FileUpload({
  kind,
  file,
  disabled = false,
  appearance = "light",
  onChange,
  onError,
}: FileUploadProps) {
  const inputId = useId();

  const inputRef =
    useRef<HTMLInputElement>(null);

  const [dragging, setDragging] =
    useState(false);

  const dark = appearance === "dark";

  const label =
    kind === "dataset"
      ? "dataset"
      : "document";

  function selectFiles(
    files: FileList | null,
  ) {
    if (disabled || !files?.length) {
      return;
    }

    if (files.length !== 1) {
      onError(
        "Please select one file at a time.",
      );

      return;
    }

    const selected = files[0];

    const validationError =
      validateUploadFile(
        selected,
        kind,
      );

    if (validationError) {
      onError(validationError);
      return;
    }

    onError("");

    onChange(selected);
  }

  return (
    <div className="space-y-3">

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={getAllowedExtensions(kind).join(",")}
        disabled={disabled}
        aria-label={`Select ${label}`}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          selectFiles(
            event.currentTarget.files,
          );

          event.currentTarget.value = "";
        }}
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();

          if (!disabled) {
            setDragging(true);
          }
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();

          setDragging(false);

          selectFiles(
            event.dataTransfer.files,
          );
        }}
        className={[
          "rounded-2xl border border-dashed p-6 text-center transition-colors",
          dragging
            ? dark
              ? "border-indigo-200 bg-white/15"
              : "border-primary bg-secondary"
            : dark
              ? "border-white/20 bg-white/5"
              : "border-border bg-background",
          disabled
            ? "opacity-50"
            : "",
        ].join(" ")}
      >

        <div
          className={[
            "mx-auto flex size-12 items-center justify-center rounded-2xl",
            dark
              ? "bg-white/10 text-indigo-200"
              : "bg-secondary text-primary",
          ].join(" ")}
        >
          <UploadCloud
            className="size-6"
            aria-hidden="true"
          />
        </div>

        <p className="mt-3 text-sm font-semibold">
          Drag and drop your {label}
        </p>

        <p
          className={[
            "mt-2 text-xs",
            dark
              ? "text-slate-400"
              : "text-muted-foreground",
          ].join(" ")}
        >
          {kind === "dataset"
            ? "CSV or XLSX"
            : "PDF or XLSX"}
          {" · Up to 10 MiB"}
        </p>

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            inputRef.current?.click();
          }}
          className={[
            "mt-4 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed",
            dark
              ? "bg-white/10 text-white hover:bg-white/20"
              : "bg-primary text-primary-foreground hover:opacity-90",
          ].join(" ")}
        >
          Browse files
        </button>

      </div>

      {file && (
        <div
          className={[
            "flex min-w-0 items-center gap-3 rounded-xl border p-3",
            dark
              ? "border-white/10 bg-white/5"
              : "border-border bg-background",
          ].join(" ")}
        >

          <FileText
            className={[
              "size-5 shrink-0",
              dark
                ? "text-indigo-200"
                : "text-primary",
            ].join(" ")}
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1">

            <p
              title={file.name}
              className="truncate text-xs font-semibold"
            >
              {file.name}
            </p>

            <p
              className={[
                "mt-1 text-[11px]",
                dark
                  ? "text-slate-400"
                  : "text-muted-foreground",
              ].join(" ")}
            >
              {formatFileSize(file.size)}
            </p>

          </div>

          <button
            type="button"
            disabled={disabled}
            aria-label="Remove selected file"
            onClick={() => {
              onChange(null);
              onError("");
            }}
            className="rounded-lg p-2 opacity-70 hover:opacity-100 disabled:cursor-not-allowed"
          >
            <X
              className="size-4"
              aria-hidden="true"
            />
          </button>

        </div>
      )}

    </div>
  );
}

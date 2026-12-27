"use client";

import {
  useRef,
} from "react";

import {
  FileSpreadsheet,
  Paperclip,
  X,
} from "lucide-react";

import {
  validateDatasetFile,
} from "@/lib/analysis-validation";

interface DatasetAttachmentProps {
  file: File | null;
  disabled?: boolean;
  onChange: (file: File | null) => void;
  onError: (message: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetAttachment({
  file,
  disabled = false,
  onChange,
  onError,
}: DatasetAttachmentProps) {
  const inputRef =
    useRef<HTMLInputElement>(null);

  function handleSelection(
    selected: File | undefined,
  ) {
    if (!selected) {
      return;
    }

    const error =
      validateDatasetFile(selected);

    if (error) {
      onError(error);
      return;
    }

    onError("");
    onChange(selected);
  }

  return (
    <div className="space-y-2">

      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        aria-label="Select CSV dataset"
        disabled={disabled}
        className="hidden"
        onChange={(event) => {
          handleSelection(
            event.target.files?.[0],
          );

          event.target.value = "";
        }}
      />

      {file ? (
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-3">

          <FileSpreadsheet
            className="size-5 shrink-0 text-indigo-200"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1">

            <p className="truncate text-xs font-medium text-white">
              {file.name}
            </p>

            <p className="mt-1 text-[11px] text-slate-400">
              {formatFileSize(file.size)}
            </p>

          </div>

          <button
            type="button"
            aria-label="Remove dataset"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              onError("");
            }}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-50"
          >
            <X className="size-4" />
          </button>

        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            inputRef.current?.click()
          }
          className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-indigo-200 hover:bg-white/10 disabled:opacity-50"
        >
          <Paperclip className="size-4" />

          Attach CSV dataset
        </button>
      )}

      <p className="text-[11px] text-slate-400">
        Optional CSV attachment · Maximum 10 MiB
      </p>

    </div>
  );
}
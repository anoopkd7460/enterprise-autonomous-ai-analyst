
"use client";

import {
  ArrowUpRight,
  FileUp,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";

import { FileUpload } from "@/components/shared/file-upload";

interface DocumentUploadProps {
  file: File | null;
  canModify: boolean;
  disabled: boolean;
  uploading: boolean;
  onChange: (file: File | null) => void;
  onError: (message: string) => void;
  onUpload: () => Promise<void>;
}

export function DocumentUpload({
  file,
  canModify,
  disabled,
  uploading,
  onChange,
  onError,
  onUpload,
}: DocumentUploadProps) {
  if (!canModify) {
    return (
      <section className="editorial-card p-5 sm:p-6">
        <div className="flex size-12 items-center justify-center rounded-xl bg-secondary text-primary">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </div>

        <h2 className="mt-4 font-heading text-lg font-semibold">
          Read-only document access
        </h2>

        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Your account can browse authorized documents.
          Uploading and deleting documents requires additional
          permissions.
        </p>
      </section>
    );
  }

  return (
    <section className="intelligence-surface min-w-0 p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-indigo-200">
          <FileUp className="size-5" aria-hidden="true" />
        </div>

        <div>
          <h2 className="font-heading text-lg font-semibold">
            Document ingestion
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Build your business knowledge library.
          </p>
        </div>
      </div>

      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onUpload();
        }}
      >
        <FileUpload
          kind="document"
          appearance="dark"
          file={file}
          disabled={disabled}
          onChange={onChange}
          onError={onError}
        />

        <button
          type="submit"
          disabled={!file || disabled}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-100 px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? (
            <>
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
              Indexing document...
            </>
          ) : (
            <>
              Index document
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
        <p className="text-xs leading-5 text-slate-400">
          Indexed document content becomes available for
          authorized business analysis.
        </p>

        <p className="text-xs leading-5 text-slate-400">
          Unlike temporary datasets, indexed knowledge remains
          stored until the document is removed.
        </p>

        <p className="text-xs leading-5 text-slate-400">
          If indexing times out, refresh the library before
          attempting another upload.
        </p>
      </div>
    </section>
  );
}


"use client";

import { useState } from "react";

import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Trash2,
} from "lucide-react";

import type {
  DocumentListResponse,
  DocumentMetadata,
} from "@/types/document";

interface DocumentLibraryProps {
  page: DocumentListResponse | null;
  offset: number;
  pageSize: number;
  loading: boolean;
  busy: boolean;
  canModify: boolean;
  canGoNext: boolean;
  error: string;
  deletingId: string | null;
  onRefresh: () => void;
  onPageChange: (offset: number) => void;
  onDelete: (document: DocumentMetadata) => Promise<void>;
}

export function DocumentLibrary({
  page,
  offset,
  pageSize,
  loading,
  busy,
  canModify,
  canGoNext,
  error,
  deletingId,
  onRefresh,
  onPageChange,
  onDelete,
}: DocumentLibraryProps) {
  const [confirmationId, setConfirmationId] =
    useState<string | null>(null);

  const documents = page?.documents ?? [];

  function changePage(nextOffset: number) {
    setConfirmationId(null);
    onPageChange(nextOffset);
  }

  function refresh() {
    setConfirmationId(null);
    onRefresh();
  }

  return (
    <section
      aria-label="Document library"
      aria-busy={loading}
      className="editorial-card min-w-0 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="section-eyebrow">
            Authorized knowledge
          </p>

          <h2 className="mt-2 font-heading text-xl font-semibold">
            Document library
          </h2>

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Browse and manage documents you are authorized
            to access.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={refresh}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`size-4 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh library
        </button>
      </div>

      <div className="mt-5">
        {loading ? (
          <div
            role="status"
            className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"
          >
            <LoaderCircle
              className="size-7 animate-spin text-primary"
              aria-hidden="true"
            />

            <p className="text-sm font-medium">
              Loading your documents...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border p-5"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="size-5 shrink-0 text-destructive"
                aria-hidden="true"
              />

              <p className="text-sm leading-6">
                {error}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={refresh}
              className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        ) : documents.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-4 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-secondary text-primary">
              <FolderOpen
                className="size-7"
                aria-hidden="true"
              />
            </div>

            <h3 className="font-heading text-lg font-semibold">
              No documents on this page
            </h3>

            <p className="max-w-md text-sm leading-6 text-muted-foreground">
              {offset > 0
                ? "Return to a previous page or refresh your library."
                : canModify
                  ? "Upload a business document to begin building your knowledge library."
                  : "Documents shared with your account will appear here."}
            </p>
          </div>
        ) : (
          <div className="divide-y rounded-xl border">
            {documents.map((document) => {
              const filename =
                document.filename ?? "Unavailable document";

              const isExcel = filename
                .toLowerCase()
                .endsWith(".xlsx");

              const DocumentIcon =
                isExcel ? FileSpreadsheet : FileText;

              const mayDelete =
                canModify && document.can_delete;

              const confirming =
                confirmationId === document.resource_id;

              const deleting =
                deletingId === document.resource_id;

              return (
                <article
                  key={document.resource_id}
                  className="min-w-0 p-4"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                      <DocumentIcon
                        className="size-5"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1 basis-40">
                      <h3 className="break-words text-sm font-semibold">
                        {filename}
                      </h3>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {document.access === "owner"
                          ? "Owned by you"
                          : "Shared with you"}
                      </p>
                    </div>

                    <span
                      className={[
                        "rounded-full px-3 py-1 text-xs font-medium",
                        document.status === "available"
                          ? "bg-emerald-500/10 text-emerald-700"
                          : "bg-amber-500/10 text-amber-700",
                      ].join(" ")}
                    >
                      {document.status === "available"
                        ? "Available"
                        : "Unavailable"}
                    </span>

                    {mayDelete ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete ${filename}`}
                        onClick={() => {
                          setConfirmationId(
                            document.resource_id,
                          );
                        }}
                        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs text-destructive hover:bg-destructive/5 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deleting ? (
                          <LoaderCircle
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Trash2
                            className="size-4"
                            aria-hidden="true"
                          />
                        )}
                        Delete
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <LockKeyhole
                          className="size-3.5"
                          aria-hidden="true"
                        />
                        Protected
                      </span>
                    )}
                  </div>

                  {confirming && mayDelete && (
                    <div
                      role="group"
                      aria-label="Confirm document deletion"
                      className="mt-4 rounded-xl border border-destructive/20 bg-destructive/5 p-4"
                    >
                      <p className="break-words text-sm font-semibold">
                        Remove {filename}?
                      </p>

                      <p className="mt-2 text-xs leading-5 text-muted-foreground">
                        Access will be revoked for all users
                        of this document. Indexed content will
                        be removed. This action cannot be undone.
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmationId(null);
                            void onDelete(document);
                          }}
                          className="rounded-lg bg-destructive px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Confirm deletion
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirmationId(null);
                          }}
                          className="rounded-lg border px-4 py-2 text-xs font-semibold hover:bg-background disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div>
          <p className="text-xs font-semibold">
            Page {Math.floor(offset / pageSize) + 1}
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            {page
              ? `${documents.length} documents on this page`
              : "Document count unavailable"}
          </p>

          {page?.has_more && !canGoNext && (
            <p className="mt-1 text-xs text-muted-foreground">
              Pagination limit reached.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous page"
            disabled={busy || offset === 0}
            onClick={() => {
              changePage(
                Math.max(0, offset - pageSize),
              );
            }}
            className="rounded-lg border p-2 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft
              className="size-4"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            aria-label="Next page"
            disabled={busy || !canGoNext}
            onClick={() => {
              changePage(offset + pageSize);
            }}
            className="rounded-lg border p-2 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight
              className="size-4"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </section>
  );
}


"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

import { DocumentUpload } from
  "@/features/documents/components/document-upload";

import { DocumentOverview } from
  "@/features/documents/components/document-overview";

import { DocumentLibrary } from
  "@/features/documents/components/document-library";

import {
  DOCUMENT_PAGE_SIZE,
  useDocumentLibrary,
} from "@/features/documents/hooks/use-document-library";

interface DocumentWorkspaceProps {
  canModify: boolean;
}

export function DocumentWorkspace({
  canModify,
}: DocumentWorkspaceProps) {
  const library = useDocumentLibrary(canModify);

  return (
    <main className="workspace-container min-w-0 space-y-5 py-5">
      <header>
        <p className="section-eyebrow">
          Business intelligence / Documents
        </p>

        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Knowledge within reach.
        </h1>

        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Build your authorized knowledge library,
          discover business evidence and manage documents
          for intelligent analysis.
        </p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.4fr)]">
        <DocumentUpload
          file={library.file}
          canModify={canModify}
          disabled={library.isBusy}
          uploading={library.mutation === "uploading"}
          onChange={library.selectFile}
          onError={library.setActionError}
          onUpload={library.upload}
        />

        <DocumentOverview page={library.page} />
      </div>

      {library.actionError && (
        <div
          role="alert"
          className="editorial-card flex items-start gap-3 p-4"
        >
          <AlertCircle
            className="size-5 shrink-0 text-destructive"
            aria-hidden="true"
          />

          <p className="break-words text-sm leading-6">
            {library.actionError}
          </p>
        </div>
      )}

      {library.notice && (
        <div
          role="status"
          className="editorial-card flex items-start gap-3 p-4"
        >
          {library.notice.tone === "warning" ? (
            <AlertTriangle
              className="size-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="size-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
          )}

          <p className="break-words text-sm leading-6">
            {library.notice.message}
          </p>
        </div>
      )}

      <DocumentLibrary
        page={library.page}
        offset={library.offset}
        pageSize={DOCUMENT_PAGE_SIZE}
        loading={library.loading}
        busy={library.isBusy}
        canModify={canModify}
        canGoNext={library.canGoNext}
        error={library.listError}
        deletingId={library.deletingId}
        onRefresh={library.refresh}
        onPageChange={library.goToPage}
        onDelete={library.remove}
      />
    </main>
  );
}

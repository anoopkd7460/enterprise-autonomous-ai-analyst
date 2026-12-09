
"use client";

import { useEffect, useRef, useState } from "react";

import {
  fetchDocuments,
  uploadBusinessDocument,
  removeBusinessDocument,
} from "@/services/document-service";

import { ApiError } from "@/services/api-client";
import { validateUploadFile } from "@/lib/upload-validation";

import type {
  DocumentListResponse,
  DocumentMetadata,
} from "@/types/document";

export const DOCUMENT_PAGE_SIZE = 20;

const MAX_OFFSET = 10_000;

type MutationStatus = "idle" | "uploading" | "deleting";

interface Notice {
  tone: "success" | "warning";
  message: string;
}

function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      window.location.replace("/login");
    }

    return error.message;
  }

  return fallback;
}

export function useDocumentLibrary(canModify: boolean) {
  const [page, setPage] =
    useState<DocumentListResponse | null>(null);

  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [listError, setListError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const [mutation, setMutation] =
    useState<MutationStatus>("idle");

  const [deletingId, setDeletingId] =
    useState<string | null>(null);

  const mutationRef = useRef(false);

  const isBusy = loading || mutation !== "idle";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const result = await fetchDocuments(
          DOCUMENT_PAGE_SIZE,
          offset,
        );

        if (cancelled) {
          return;
        }

        if (
          result.offset !== offset ||
          result.limit !== DOCUMENT_PAGE_SIZE
        ) {
          throw new ApiError(
            502,
            "Invalid document pagination response.",
          );
        }

        setPage(result);
        setListError("");
      } catch (error) {
        if (cancelled) {
          return;
        }

        setPage(null);
        setListError(
          getErrorMessage(
            error,
            "Unable to load your document library.",
          ),
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [offset, revision]);

  function reload(nextOffset: number) {
    setLoading(true);
    setPage(null);
    setListError("");
    setOffset(nextOffset);
    setRevision((previous) => previous + 1);
  }

  function refresh() {
    if (isBusy || mutationRef.current) {
      return;
    }

    reload(offset);
  }

  function goToPage(nextOffset: number) {
    if (
      isBusy ||
      mutationRef.current ||
      !Number.isSafeInteger(nextOffset) ||
      nextOffset < 0 ||
      nextOffset > MAX_OFFSET ||
      nextOffset % DOCUMENT_PAGE_SIZE !== 0
    ) {
      return;
    }

    reload(nextOffset);
  }

  function selectFile(selected: File | null) {
    if (!canModify || isBusy || mutationRef.current) {
      return;
    }

    if (selected) {
      const error = validateUploadFile(
        selected,
        "document",
      );

      if (error) {
        setActionError(error);
        return;
      }
    }

    setFile(selected);
    setActionError("");
    setNotice(null);
  }

  async function upload() {
    if (
      !canModify ||
      !file ||
      isBusy ||
      mutationRef.current
    ) {
      return;
    }

    const error = validateUploadFile(file, "document");

    if (error) {
      setActionError(error);
      return;
    }

    mutationRef.current = true;
    setMutation("uploading");
    setActionError("");
    setNotice(null);

    try {
      const result = await uploadBusinessDocument(file);

      setFile(null);

      setNotice({
        tone: "success",
        message: `${result.filename} was indexed successfully.`,
      });

      reload(0);
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          "Unable to index the document.",
        ),
      );
    } finally {
      mutationRef.current = false;
      setMutation("idle");
    }
  }

  async function remove(document: DocumentMetadata) {
    const authorizedDocument = page?.documents.find(
      (item) => item.resource_id === document.resource_id,
    );

    if (
      !canModify ||
      !authorizedDocument?.can_delete ||
      isBusy ||
      mutationRef.current
    ) {
      return;
    }

    mutationRef.current = true;
    setMutation("deleting");
    setDeletingId(document.resource_id);
    setActionError("");
    setNotice(null);

    try {
      const result = await removeBusinessDocument(
        document.resource_id,
      );

      if (result.status === "cleanup_pending") {
        setNotice({
          tone: "warning",
          message:
            "Document access has been revoked. Storage cleanup is pending.",
        });
      } else {
        setNotice({
          tone: "success",
          message: "Document deleted successfully.",
        });
      }

      const nextOffset =
        page && page.documents.length === 1 && offset > 0
          ? Math.max(0, offset - DOCUMENT_PAGE_SIZE)
          : offset;

      reload(nextOffset);
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          "Unable to delete the document.",
        ),
      );

      // A failed response does not always mean
      // the backend mutation was unsuccessful.
      reload(offset);
    } finally {
      mutationRef.current = false;
      setMutation("idle");
      setDeletingId(null);
    }
  }

  return {
    page,
    offset,
    loading,
    file,
    listError,
    actionError,
    notice,
    mutation,
    deletingId,
    isBusy,
    selectFile,
    upload,
    remove,
    refresh,
    goToPage,
    setActionError,
    canGoNext:
      Boolean(page?.has_more) &&
      offset + DOCUMENT_PAGE_SIZE <= MAX_OFFSET,
  };
}

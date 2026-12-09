
export const MAX_UPLOAD_BYTES =
  10 * 1024 * 1024;

export const MAX_UPLOAD_REQUEST_BYTES =
  MAX_UPLOAD_BYTES + 64 * 1024;

export const DATASET_EXTENSIONS = [
  ".csv",
  ".xlsx",
] as const;

export const DOCUMENT_EXTENSIONS = [
  ".pdf",
  ".xlsx",
] as const;

export type UploadKind =
  | "dataset"
  | "document";

interface UploadFile {
  name: string;
  size: number;
}

export function getAllowedExtensions(
  kind: UploadKind,
): readonly string[] {

  return kind === "dataset"
    ? DATASET_EXTENSIONS
    : DOCUMENT_EXTENSIONS;
}

export function validateUploadFile(
  file: UploadFile,
  kind: UploadKind,
): string | null {

  const filename = file.name.trim();

  if (
    !filename ||
    filename.length > 255 ||
    /[\u0000-\u001f\u007f]/.test(filename) ||
    filename.includes("/") ||
    filename.includes("\\")
  ) {
    return "The filename is invalid.";
  }

  const extensionIndex =
    filename.lastIndexOf(".");

  const extension =
    extensionIndex > 0
      ? filename
          .slice(extensionIndex)
          .toLowerCase()
      : "";

  if (
    !getAllowedExtensions(kind)
      .includes(extension)
  ) {
    return kind === "dataset"
      ? "Please select a CSV or XLSX dataset."
      : "Please select a PDF or XLSX document.";
  }

  if (
    !Number.isSafeInteger(file.size) ||
    file.size <= 0
  ) {
    return "The selected file is empty or invalid.";
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return "The file exceeds the 10 MiB upload limit.";
  }

  return null;
}

export function formatFileSize(
  bytes: number,
): string {

  if (
    !Number.isFinite(bytes) ||
    bytes < 0
  ) {
    return "Unknown size";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {

    return `${(bytes / 1024).toFixed(1)} KiB`;

  }

  return `${
    (bytes / (1024 * 1024)).toFixed(2)
  } MiB`;
}

export function isResourceId(
  value: unknown,
): value is string {

  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}

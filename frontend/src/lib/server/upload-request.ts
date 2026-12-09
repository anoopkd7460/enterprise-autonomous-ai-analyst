
import "server-only";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_REQUEST_BYTES,
  validateUploadFile,
  type UploadKind,
} from "@/lib/upload-validation";

export async function readBoundedRequestBody(
  request: Request,
  maximum: number,
): Promise<Uint8Array<ArrayBuffer>> {

  const declaredLength =
    request.headers.get("content-length");

  if (declaredLength !== null) {

    if (!/^\d+$/.test(declaredLength)) {

      throw new BackendError(
        400,
        "Invalid request length.",
      );

    }

    const size = Number(declaredLength);

    if (
      !Number.isSafeInteger(size) ||
      size > maximum
    ) {

      throw new BackendError(
        413,
        "Upload exceeds the permitted size.",
      );

    }

  }

  if (!request.body) {

    throw new BackendError(
      400,
      "Upload request is empty.",
    );

  }

  const reader =
    request.body.getReader();

  const chunks: Uint8Array[] = [];

  let totalBytes = 0;

  try {

    while (true) {

      const {
        done,
        value,
      } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > maximum) {

        await reader.cancel().catch(
          () => undefined,
        );

        throw new BackendError(
          413,
          "Upload exceeds the permitted size.",
        );

      }

      chunks.push(value);

    }

  } finally {

    reader.releaseLock();

  }

  const body = new Uint8Array(
    totalBytes,
  );

  let offset = 0;

  for (const chunk of chunks) {

    body.set(chunk, offset);

    offset += chunk.byteLength;

  }

  return body;
}

export async function parseBoundedMultipart(
  request: Request,
  maximum: number,
): Promise<FormData> {

  const contentType =
    request.headers.get("content-type") ?? "";

  if (
    !contentType.toLowerCase().startsWith(
      "multipart/form-data;",
    )
  ) {

    throw new BackendError(
      415,
      "Multipart form data is required.",
    );

  }

  const body =
    await readBoundedRequestBody(
      request,
      maximum,
    );

  try {

    return await new Response(
      body,
      {
        headers: {
          "Content-Type": contentType,
        },
      },
    ).formData();

  } catch {

    throw new BackendError(
      400,
      "Invalid multipart upload.",
    );

  }
}

export async function parseFileUpload(
  request: Request,
  kind: UploadKind,
): Promise<FormData> {

  const incoming =
    await parseBoundedMultipart(
      request,
      MAX_UPLOAD_REQUEST_BYTES,
    );

  for (const key of incoming.keys()) {

    if (key !== "file") {

      throw new BackendError(
        400,
        "Unexpected upload field.",
      );

    }

  }

  if (
    incoming.getAll("file").length !== 1
  ) {

    throw new BackendError(
      400,
      "Exactly one file is required.",
    );

  }

  const file =
    incoming.get("file");

  if (!(file instanceof File)) {

    throw new BackendError(
      400,
      "Invalid file attachment.",
    );

  }

  const validationError =
    validateUploadFile(
      file,
      kind,
    );

  if (validationError) {

    throw new BackendError(
      file.size > MAX_UPLOAD_BYTES
        ? 413
        : 400,

      validationError,
    );

  }

  const outgoing = new FormData();

  outgoing.set(
    "file",
    file,
    file.name,
  );

  return outgoing;
}

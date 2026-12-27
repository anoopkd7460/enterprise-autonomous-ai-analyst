import { isResourceId } from "@/lib/upload-validation";

import "server-only";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  MAX_ANALYSIS_REQUEST_BYTES,
  validateDatasetFile,
  validateQuestion,
} from "@/lib/analysis-validation";

async function readBoundedBody(
  request: Request,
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

    const length = Number(declaredLength);

    if (
      !Number.isSafeInteger(length) ||
      length > MAX_ANALYSIS_REQUEST_BYTES
    ) {
      throw new BackendError(
        413,
        "Analysis upload exceeds the size limit.",
      );
    }
  }

  if (!request.body) {
    throw new BackendError(
      400,
      "Analysis request is empty.",
    );
  }

  const reader = request.body.getReader();

  const chunks: Uint8Array[] = [];

  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } =
        await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (
        totalBytes >
        MAX_ANALYSIS_REQUEST_BYTES
      ) {
        await reader.cancel().catch(
          () => undefined,
        );

        throw new BackendError(
          413,
          "Analysis upload exceeds the size limit.",
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);

  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
}

export async function parseAnalysisRequest(
  request: Request,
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

  const body = await readBoundedBody(
    request,
  );

  let incoming: FormData;

  try {
    incoming = await new Response(body, {
      headers: {
        "Content-Type": contentType,
      },
    }).formData();
  } catch {
    throw new BackendError(
      400,
      "Invalid analysis request.",
    );
  }

  for (const key of incoming.keys()) {
    if (key !== "question" && key !== "file" && key !== "source_id") {
      throw new BackendError(
        400,
        "Unexpected analysis request field.",
      );
    }
  }

  if (
    incoming.getAll("question").length !== 1 ||
    incoming.getAll("file").length > 1
  ) {
    throw new BackendError(
      400,
      "Invalid or duplicate request fields.",
    );
  }

  const question = incoming.get("question");

  const questionError =
    validateQuestion(question);

  if (questionError) {
    throw new BackendError(
      400,
      questionError,
    );
  }

  const outgoing = new FormData();
  const source = incoming.get("source_id");
  if (source !== null) {
    if (incoming.getAll("source_id").length !== 1 || typeof source !== "string" || !isResourceId(source)) {
      throw new BackendError(400, "Invalid source identifier.");
    }
    outgoing.set("source_id", source);
  }

  outgoing.set(
    "question",
    (question as string).trim(),
  );

  const file = incoming.get("file");

  if (file !== null) {
    if (!(file instanceof File)) {
      throw new BackendError(
        400,
        "Invalid dataset attachment.",
      );
    }

    const fileError =
      validateDatasetFile(file);

    if (fileError) {
      throw new BackendError(
        file.size > 10 * 1024 * 1024
          ? 413
          : 400,
        fileError,
      );
    }

    outgoing.set("file", file, file.name);
  }

  return outgoing;
}

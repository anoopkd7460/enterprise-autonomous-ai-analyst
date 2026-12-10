import {
  isRecord,
} from "@/lib/response-validation";

import {
  MAX_CHART_POINTS,
  MAX_BASE64_LENGTH,
  MAX_TYPED_ARRAY_BYTES,
} from "@/features/visualizations/lib/chart-limits";

type NumericArrayValue =
  | number
  | null;

interface NumericType {
  bytes: number;

  read: (
    view: DataView,
    offset: number,
  ) => number;
}

const numericTypes = new Map<string, NumericType>([
  [
    "i1",
    {
      bytes: 1,
      read: (view, offset) =>
        view.getInt8(offset),
    },
  ],
  [
    "u1",
    {
      bytes: 1,
      read: (view, offset) =>
        view.getUint8(offset),
    },
  ],
  [
    "i2",
    {
      bytes: 2,
      read: (view, offset) =>
        view.getInt16(offset, true),
    },
  ],
  [
    "u2",
    {
      bytes: 2,
      read: (view, offset) =>
        view.getUint16(offset, true),
    },
  ],
  [
    "i4",
    {
      bytes: 4,
      read: (view, offset) =>
        view.getInt32(offset, true),
    },
  ],
  [
    "u4",
    {
      bytes: 4,
      read: (view, offset) =>
        view.getUint32(offset, true),
    },
  ],
  [
    "f4",
    {
      bytes: 4,
      read: (view, offset) =>
        view.getFloat32(offset, true),
    },
  ],
  [
    "f8",
    {
      bytes: 8,
      read: (view, offset) =>
        view.getFloat64(offset, true),
    },
  ],
]);

function decodeBase64(
  value: string,
): Uint8Array<ArrayBuffer> | null {
  if (
    value.length === 0 ||
    value.length > MAX_BASE64_LENGTH ||
    value.length % 4 !== 0
  ) {
    return null;
  }

  const validBase64 =
    /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

  if (!validBase64.test(value)) {
    return null;
  }

  try {
    const decoded = atob(value);

    if (
      decoded.length === 0 ||
      decoded.length > MAX_TYPED_ARRAY_BYTES
    ) {
      return null;
    }

    const bytes = new Uint8Array(
      decoded.length,
    );

    for (
      let index = 0;
      index < decoded.length;
      index += 1
    ) {
      bytes[index] = decoded.charCodeAt(index);
    }

    return bytes;
  } catch {
    return null;
  }
}

function hasValidShape(
  shape: unknown,
  pointCount: number,
): boolean {
  if (shape === undefined) {
    return true;
  }

  if (typeof shape === "number") {
    return (
      Number.isSafeInteger(shape) &&
      shape === pointCount
    );
  }

  if (
    typeof shape === "string" &&
    /^\d+$/.test(shape.trim())
  ) {
    return (
      Number(shape.trim()) === pointCount
    );
  }

  return false;
}

function decodeTypedArray(
  value: Record<string, unknown>,
): NumericArrayValue[] | null {
  if (
    typeof value.dtype !== "string" ||
    typeof value.bdata !== "string"
  ) {
    return null;
  }

  const numericType = numericTypes.get(
    value.dtype,
  );

  if (!numericType) {
    return null;
  }

  const bytes = decodeBase64(value.bdata);

  if (
    !bytes ||
    bytes.byteLength % numericType.bytes !== 0
  ) {
    return null;
  }

  const pointCount =
    bytes.byteLength / numericType.bytes;

  if (
    pointCount < 1 ||
    pointCount > MAX_CHART_POINTS ||
    !hasValidShape(value.shape, pointCount)
  ) {
    return null;
  }

  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  );

  const result: NumericArrayValue[] = [];

  for (
    let index = 0;
    index < pointCount;
    index += 1
  ) {
    const number = numericType.read(
      view,
      index * numericType.bytes,
    );

    result.push(
      Number.isFinite(number)
        ? number
        : null,
    );
  }

  return result;
}

export function decodePlotlyNumericArray(
  value: unknown,
): NumericArrayValue[] | null {
  if (Array.isArray(value)) {
    if (value.length > MAX_CHART_POINTS) {
      return null;
    }

    const result: NumericArrayValue[] = [];

    for (const item of value) {
      if (item === null) {
        result.push(null);
        continue;
      }

      if (typeof item !== "number") {
        return null;
      }

      result.push(
        Number.isFinite(item)
          ? item
          : null,
      );
    }

    return result;
  }

  if (!isRecord(value)) {
    return null;
  }

  return decodeTypedArray(value);
}

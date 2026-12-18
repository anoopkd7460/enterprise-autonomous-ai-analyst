export function isRecord(
  value: unknown,
): value is Record<string, unknown> {

  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export function isCount(
  value: unknown,
): value is number {

  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

export function isFiniteNumber(
  value: unknown,
): value is number {

  return (
    typeof value === "number" &&
    Number.isFinite(value)
  );
}

export function isNullableNumber(
  value: unknown,
): value is number | null {

  return (
    value === null ||
    isFiniteNumber(value)
  );
}

export function isPercentage(
  value: unknown,
): value is number {

  return (
    isFiniteNumber(value) &&
    value >= 0 &&
    value <= 100
  );
}

export function isBoundedString(
  value: unknown,
  maximum: number,
): value is string {

  return (
    typeof value === "string" &&
    Array.from(value).length <= maximum
  );
}

export function isNonEmptyString(
  value: unknown,
  maximum: number,
): value is string {

  return (
    isBoundedString(
      value,
      maximum,
    ) &&
    value.trim().length > 0
  );
}
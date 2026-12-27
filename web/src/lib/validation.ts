export interface NumericRange {
  readonly min: number;
  readonly max: number;
}

export const ML_FIELD_LIMITS = {
  N: { min: 0, max: 200 },
  P: { min: 0, max: 200 },
  K: { min: 0, max: 250 },
  temperature: { min: -10, max: 60 },
  humidity: { min: 0, max: 100 },
  ph: { min: 0, max: 14 },
  rainfall: { min: 0, max: 1000 },
} as const satisfies Record<string, NumericRange>;

export const RULE_FIELD_LIMITS = {
  soilPh: { min: 0, max: 14 },
} as const satisfies Record<string, NumericRange>;

export type NumericCheckResult =
  | { allowed: true }
  | { allowed: false; message: string };

const PARTIAL_NUMBER_RE = /^-?\d*\.?\d*$/;

/**
 * Validates a candidate numeric input string during typing or paste.
 * Allows empty strings and partial numeric forms ("-", "6.", "-.")
 * when compatible with [min, max], and rejects values outside bounds
 * without clamping.
 */
export function checkNumericInputCandidate(
  candidate: string,
  min: number,
  max: number
): NumericCheckResult {
  const trimmed = candidate.trim();
  if (trimmed === "") {
    return { allowed: true };
  }

  if (/[eE+]/.test(trimmed) || !PARTIAL_NUMBER_RE.test(trimmed)) {
    return { allowed: false, message: "Enter a valid number." };
  }

  if (trimmed.startsWith("-") && min >= 0) {
    return { allowed: false, message: `Minimum is ${min}` };
  }

  // Partial prefixes that are not yet complete numbers
  if (trimmed === "-" || trimmed === "." || trimmed === "-.") {
    return { allowed: true };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { allowed: false, message: "Enter a valid number." };
  }

  if (parsed > max) {
    return { allowed: false, message: `Maximum is ${max}` };
  }

  if (parsed < min) {
    // Allow "-0" or "-0." when min < 0, otherwise reject below negative min
    if (min < 0 && parsed === 0) {
      return { allowed: true };
    }
    return { allowed: false, message: `Minimum is ${min}` };
  }

  return { allowed: true };
}

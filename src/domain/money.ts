/**
 * Money is always handled as integer centimes of MAD (1 MAD = 100 centimes).
 * Never use floating-point arithmetic for amounts.
 */
export const MAX_AMOUNT_CENTS = 100_000_000_000; // 1 billion MAD — sanity ceiling

/**
 * Parses a user-entered MAD amount ("1250", "1 250,50", "1250.5") into centimes without floats.
 * Returns null when the input is not a valid non-negative amount with at most 2 decimals.
 */
export function parseMadToCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(/(mad|dh|dhs|درهم)$/i, "");
  if (!cleaned) return null;
  const match = /^(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = match[1]!;
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = Number(whole) * 100 + Number(fraction);
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}

/** Formats centimes as a plain decimal string ("1250.50") for form fields. */
export function centsToDecimalString(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${String(frac).padStart(2, "0")}`;
}

export function sumCents(values: readonly number[]): number {
  let total = 0;
  for (const v of values) {
    if (!Number.isSafeInteger(v)) throw new Error("Amounts must be integer centimes");
    total += v;
  }
  if (!Number.isSafeInteger(total)) throw new Error("Amount overflow");
  return total;
}

export function multiplyCents(cents: number, factor: number): number {
  if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(factor)) {
    throw new Error("Amounts and factors must be integers");
  }
  const result = cents * factor;
  if (!Number.isSafeInteger(result)) throw new Error("Amount overflow");
  return result;
}

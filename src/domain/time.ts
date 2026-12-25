/**
 * Time handling rules:
 *  - All instants are stored in UTC (`timestamptz`).
 *  - Users enter and read local Moroccan wall-clock time (Africa/Casablanca). Morocco's offset
 *    changes (UTC+1 most of the year, UTC+0 around Ramadan), so conversions always go through
 *    the IANA time-zone database via Intl — never a fixed offset.
 *  - Rental intervals are half-open: [start, end).
 */
export const APP_TIME_ZONE = "Africa/Casablanca";

const HOUR_MS = 3_600_000;
export const DURATION = { hour: HOUR_MS, day: 24 * HOUR_MS, week: 7 * 24 * HOUR_MS } as const;

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let f = partsFormatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatterCache.set(timeZone, f);
  }
  return f;
}

/** Offset (ms) of `timeZone` from UTC at the given instant. */
export function timeZoneOffsetMs(instant: Date, timeZone = APP_TIME_ZONE): number {
  const parts = Object.fromEntries(
    partsFormatter(timeZone)
      .formatToParts(instant)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, Number(p.value)]),
  ) as Record<string, number>;
  const asUtc = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Converts a local wall-clock value ("2026-05-01T09:00") in `timeZone` to a UTC Date.
 * Returns null for malformed or impossible values. For a wall-clock time skipped by a DST
 * transition, the result is shifted forward by the transition (standard behaviour).
 */
export function zonedLocalToUtc(local: string, timeZone = APP_TIME_ZONE): Date | null {
  const m = LOCAL_RE.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number) as number[];
  if (mo! < 1 || mo! > 12 || d! < 1 || d! > 31 || h! > 23 || mi! > 59 || s! > 59) return null;
  const naive = Date.UTC(y!, mo! - 1, d!, h!, mi!, s!);
  const check = new Date(naive);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo! - 1) return null; // e.g. 31 Feb
  let guess = naive - timeZoneOffsetMs(new Date(naive), timeZone);
  // Second pass handles instants close to an offset change.
  const offset2 = timeZoneOffsetMs(new Date(guess), timeZone);
  guess = naive - offset2;
  return new Date(guess);
}

/** Formats a UTC Date as a local "YYYY-MM-DDTHH:mm" value for <input type="datetime-local">. */
export function utcToZonedLocalInput(date: Date, timeZone = APP_TIME_ZONE): string {
  const local = new Date(date.getTime() + timeZoneOffsetMs(date, timeZone));
  return local.toISOString().slice(0, 16);
}

export type IntervalError =
  | "invalid_dates"
  | "end_before_start"
  | "start_in_past"
  | "too_long"
  | "too_far_ahead"
  | "below_minimum";

export const RENTAL_RULES = {
  /** Requests may start at most this far in the past (clock skew / form latency tolerance). */
  pastToleranceMs: 15 * 60_000,
  maxDurationMs: 366 * DURATION.day,
  maxAdvanceMs: 2 * 366 * DURATION.day,
} as const;

export function validateRentalInterval(
  start: Date | null,
  end: Date | null,
  opts: { now?: Date; minRentalHours?: number | null; allowPast?: boolean } = {},
): IntervalError | null {
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "invalid_dates";
  if (end.getTime() <= start.getTime()) return "end_before_start";
  const now = (opts.now ?? new Date()).getTime();
  if (!opts.allowPast && start.getTime() < now - RENTAL_RULES.pastToleranceMs) return "start_in_past";
  if (end.getTime() - start.getTime() > RENTAL_RULES.maxDurationMs) return "too_long";
  if (start.getTime() - now > RENTAL_RULES.maxAdvanceMs) return "too_far_ahead";
  if (opts.minRentalHours && end.getTime() - start.getTime() < opts.minRentalHours * DURATION.hour) {
    return "below_minimum";
  }
  return null;
}

/** Half-open interval overlap. */
export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

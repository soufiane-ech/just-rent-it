/**
 * Application errors carry a stable `code` that maps to the localised message `errors.<code>`.
 * They never contain stack traces, SQL or infrastructure details when shown to users.
 */
export type ErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation"
  | "rate_limited"
  | "conflict"
  | "invalid_transition"
  | "insufficient_stock"
  | "capacity_below_allocations"
  | "business_not_approved"
  | "business_suspended"
  | "own_product"
  | "quote_expired"
  | "request_closed"
  | "not_eligible"
  | "already_reviewed"
  | "already_reported"
  | "file_invalid"
  | "file_too_large"
  | "too_many_files"
  | "active_reservations"
  | "reauth_failed"
  | "two_factor_required"
  | "invalid_credentials"
  | "email_not_verified"
  | "account_unavailable"
  | "invalid_code"
  | "too_many_attempts"
  | "two_factor_expired"
  | "invalid_password"
  | "invalid_token"
  | "password_weak"
  | "unexpected";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(code);
    this.name = "AppError";
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

/** Maps database-raised business-rule exceptions (see migrations) to application errors. */
export function mapDatabaseError(err: unknown): AppError | null {
  const message = err instanceof Error ? err.message : "";
  const cause = (err as { cause?: unknown })?.cause;
  const causeMessage = cause instanceof Error ? cause.message : "";
  const text = `${message} ${causeMessage}`;
  if (text.includes("JRI_INSUFFICIENT_STOCK")) return new AppError("insufficient_stock");
  if (text.includes("JRI_CAPACITY_BELOW_ALLOCATIONS")) return new AppError("capacity_below_allocations");
  if (text.includes("JRI_CROSS_BUSINESS_ITEM")) return new AppError("forbidden");
  const code = (err as { code?: string })?.code ?? (cause as { code?: string })?.code;
  if (code === "23505") return new AppError("conflict");
  return null;
}

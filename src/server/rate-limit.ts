import "server-only";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { AppError } from "./errors";

export type RateLimitRule = { limit: number; windowSeconds: number };

export const RATE_LIMITS = {
  sendMessage: { limit: 20, windowSeconds: 60 },
  sendMessageHourly: { limit: 200, windowSeconds: 3600 },
  newConversation: { limit: 10, windowSeconds: 3600 },
  createRequest: { limit: 10, windowSeconds: 3600 },
  createReport: { limit: 10, windowSeconds: 3600 },
  createReview: { limit: 10, windowSeconds: 3600 },
  upload: { limit: 60, windowSeconds: 3600 },
  trackEvent: { limit: 120, windowSeconds: 60 },
  mutation: { limit: 120, windowSeconds: 60 },
  // Authentication (server actions call auth.api directly, which bypasses Better Auth HTTP limits)
  signInIp: { limit: 30, windowSeconds: 600 },
  signInAccount: { limit: 8, windowSeconds: 600 },
  signUpIp: { limit: 6, windowSeconds: 3600 },
  passwordResetIp: { limit: 10, windowSeconds: 3600 },
  passwordResetAccount: { limit: 4, windowSeconds: 3600 },
  verificationEmail: { limit: 3, windowSeconds: 600 },
  twoFactorIp: { limit: 15, windowSeconds: 600 },
  passwordChange: { limit: 6, windowSeconds: 600 },
} satisfies Record<string, RateLimitRule>;

/**
 * Atomic fixed-window counter in PostgreSQL (shared by all app instances).
 * Throws `rate_limited` when the limit is exceeded.
 */
export async function enforceRateLimit(scope: keyof typeof RATE_LIMITS, subject: string) {
  // Test-only switch (integration tests hammer the same subjects); ignored in production.
  if (process.env.JRI_DISABLE_APP_RATE_LIMIT === "true" && process.env.NODE_ENV !== "production") return;
  const rule = RATE_LIMITS[scope];
  const key = `${scope}:${subject}`;
  const rows = await db.execute<{ count: number }>(sql`
    INSERT INTO rate_limits (key, count, window_start)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${rule.windowSeconds})
                   THEN 1 ELSE rate_limits.count + 1 END,
      window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${rule.windowSeconds})
                   THEN now() ELSE rate_limits.window_start END
    RETURNING count
  `);
  const count = Number(rows[0]?.count ?? 0);
  if (count > rule.limit) throw new AppError("rate_limited");
}

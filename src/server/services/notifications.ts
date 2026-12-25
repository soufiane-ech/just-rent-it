import "server-only";
import { NOTIFICATION_PARAM_DEFAULTS } from "@/lib/notification-params";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type Tx, withRls } from "../db";
import { notifications, userPreferences, users } from "../db/schema";
import { sendEmail } from "../email/mailer";
import { type EmailTemplate, renderEmail } from "../email/templates";
import { env } from "../env";
import { logger } from "../logger";

export type NotificationType =
  | "business_submitted"
  | "business_approved"
  | "business_rejected"
  | "business_suspended"
  | "business_reactivated"
  | "product_approved"
  | "product_rejected"
  | "product_unpublished"
  | "request_new"
  | "request_info_requested"
  | "request_rejected"
  | "request_cancelled"
  | "request_expired"
  | "request_customer_replied"
  | "quote_new"
  | "quote_accepted"
  | "quote_declined"
  | "quote_expired"
  | "quote_withdrawn"
  | "reservation_confirmed"
  | "reservation_cancelled"
  | "reservation_started"
  | "reservation_completed"
  | "reservation_reminder"
  | "message_new"
  | "review_new"
  | "review_response"
  | "review_eligible"
  | "report_resolved";

type EmailCategory = "requests" | "messages" | "reservations" | "reviews" | "account";

const EMAIL_CATEGORY: Record<EmailTemplate, EmailCategory> = {
  verifyEmail: "account",
  resetPassword: "account",
  existingAccountSignUp: "account",
  businessApproved: "account",
  businessRejected: "account",
  businessSuspended: "account",
  productRejected: "account",
  newRequest: "requests",
  requestUpdate: "requests",
  newQuote: "requests",
  quoteAccepted: "requests",
  quoteDeclined: "requests",
  reservationConfirmed: "reservations",
  reservationCancelled: "reservations",
  reservationReminder: "reservations",
  newMessage: "messages",
  reviewInvitation: "reviews",
};

export type NotifyInput = {
  userIds: (string | null | undefined)[];
  type: NotificationType;
  /** Path WITHOUT locale prefix, e.g. "/pro/requests/<id>". */
  href: string;
  payload?: Record<string, string | number | null>;
  /** Prevents duplicates (e.g. one "new message" notification per conversation per hour). */
  dedupeKey?: string;
  email?: EmailTemplate;
};

/** Records in-app notifications (and queues emails) inside the caller's transaction. */
export async function notify(tx: Tx, input: NotifyInput) {
  const recipients = Array.from(new Set(input.userIds.filter((id): id is string => Boolean(id))));
  if (recipients.length === 0) return;
  await tx
    .insert(notifications)
    .values(
      recipients.map((userId) => ({
        userId,
        type: input.type,
        href: input.href,
        payload: input.payload ?? {},
        dedupeKey: input.dedupeKey ?? null,
        emailTemplate: input.email ?? null,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Email outbox processor: sends queued notification emails respecting user preferences.
 * Runs right after mutations (fire-and-forget) and from the cron job (retries).
 * Rows are CLAIMED atomically (emailed_at set in the same UPDATE ... SKIP LOCKED), so two
 * concurrent processors never send the same email (at-most-once delivery; failures are
 * released for retry, up to 5 attempts).
 */
export async function processEmailOutbox(limit = 50) {
  const claimed = await withRls({ userId: null, context: "system" }, (tx) =>
    tx.execute<{ id: string }>(sql`
      UPDATE notifications SET emailed_at = now(), email_attempts = email_attempts + 1
       WHERE id IN (
         SELECT id FROM notifications
          WHERE email_template IS NOT NULL AND emailed_at IS NULL AND email_attempts < 5
          ORDER BY created_at
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED
       )
      RETURNING id`),
  );
  const ids = claimed.map((r) => r.id);
  if (ids.length === 0) return 0;

  const batch = await withRls({ userId: null, context: "system" }, (tx) =>
    tx
      .select({
        id: notifications.id,
        template: notifications.emailTemplate,
        href: notifications.href,
        payload: notifications.payload,
        email: users.email,
        locale: users.locale,
        deletedAt: users.deletedAt,
        emailRequests: userPreferences.emailRequests,
        emailMessages: userPreferences.emailMessages,
        emailReservations: userPreferences.emailReservations,
        emailReviews: userPreferences.emailReviews,
      })
      .from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .leftJoin(userPreferences, eq(userPreferences.userId, notifications.userId))
      .where(inArray(notifications.id, ids)),
  );

  for (const n of batch) {
    const template = n.template as EmailTemplate;
    const category = EMAIL_CATEGORY[template];
    const allowed =
      !n.deletedAt &&
      (category === "account" ||
        (category === "requests" && n.emailRequests !== false) ||
        (category === "messages" && n.emailMessages !== false) ||
        (category === "reservations" && n.emailReservations !== false) ||
        (category === "reviews" && n.emailReviews !== false));
    if (!allowed) continue;
    try {
      const params = Object.fromEntries(
        Object.entries({ ...NOTIFICATION_PARAM_DEFAULTS, ...(n.payload ?? {}) }).map(([k, v]) => [k, v === null ? "" : String(v)]),
      );
      const locale = n.locale || "fr";
      const url = `${env().APP_URL}/${locale}${n.href ?? ""}`;
      const content = await renderEmail(locale, template, params, url);
      await sendEmail({ to: n.email, ...content });
    } catch (err) {
      logger.warn("notifications.email_failed", { id: n.id, error: err instanceof Error ? err.message : "unknown" });
      await withRls({ userId: null, context: "system" }, (tx) =>
        tx.update(notifications).set({ emailedAt: null }).where(eq(notifications.id, n.id)),
      );
    }
  }
  return batch.length;
}

/** Fire-and-forget trigger after a committed mutation. */
export function kickEmailOutbox() {
  if (process.env.JRI_TEST === "true") return;
  void processEmailOutbox().catch((err) =>
    logger.error("notifications.outbox_error", { error: err instanceof Error ? err.message : "unknown" }),
  );
}

export async function listNotifications(userId: string, limit = 50) {
  return withRls({ userId, context: "user" }, (tx) =>
    tx
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(Math.min(limit, 100)),
  );
}

export async function countUnreadNotifications(userId: string) {
  return withRls({ userId, context: "user" }, async (tx) => {
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.n ?? 0;
  });
}

export async function markNotificationsRead(userId: string, ids?: string[]) {
  await withRls({ userId, context: "user" }, (tx) =>
    tx
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          ids && ids.length > 0 ? inArray(notifications.id, ids.slice(0, 100)) : undefined,
        ),
      ),
  );
}

export async function getPreferences(userId: string) {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return row ?? { userId, emailRequests: true, emailMessages: true, emailReservations: true, emailReviews: true };
}

export async function updatePreferences(
  userId: string,
  prefs: { emailRequests: boolean; emailMessages: boolean; emailReservations: boolean; emailReviews: boolean },
) {
  await db
    .insert(userPreferences)
    .values({ userId, ...prefs })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { ...prefs, updatedAt: new Date() } });
}


import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, withRls } from "../db";
import { businesses, businessMembers, quotes, rentalRequests, reservations, verificationDocuments } from "../db/schema";
import { logger } from "../logger";
import { storage } from "../storage";
import { notify, processEmailOutbox } from "./notifications";

/** Data retention periods (documented in docs/SECURITY.md § Retention). */
export const RETENTION = {
  analyticsDays: 395, // ≈ 13 months
  rateLimitHours: 24,
  notificationsDays: 365,
  /** Verification documents are deleted this long after the business decision. */
  verificationDocumentsDays: 90,
  /** Conversations with no activity for this long are purged (messages included). */
  conversationsInactiveDays: 3 * 365,
} as const;

/** Expires requests past their response deadline and quotes past their validity. */
export async function expireStaleRecords(now = new Date()) {
  const expiredQuotes = await db.transaction(async (tx) => {
    const qs = await tx
      .update(quotes)
      .set({ status: "expired", respondedAt: now })
      .where(and(eq(quotes.status, "sent"), lt(quotes.expiresAt, now)))
      .returning({ id: quotes.id, requestId: quotes.requestId, customerId: quotes.customerId, businessId: quotes.businessId, reference: quotes.reference });
    for (const q of qs) {
      await tx
        .update(rentalRequests)
        .set({ status: "pending", updatedAt: now })
        .where(and(eq(rentalRequests.id, q.requestId), eq(rentalRequests.status, "quoted")));
      await notify(tx, { userIds: [q.customerId], type: "quote_expired", href: `/account/requests/${q.requestId}`, payload: { reference: q.reference }, dedupeKey: `quote-expired:${q.id}` });
    }
    return qs.length;
  });

  const expiredRequests = await db.transaction(async (tx) => {
    const rs = await tx
      .update(rentalRequests)
      .set({ status: "expired", updatedAt: now })
      .where(and(inArray(rentalRequests.status, ["pending", "info_requested", "quoted"]), lt(rentalRequests.expiresAt, now)))
      .returning({ id: rentalRequests.id, customerId: rentalRequests.customerId, businessId: rentalRequests.businessId, reference: rentalRequests.reference });
    for (const r of rs) {
      await tx.update(quotes).set({ status: "expired", respondedAt: now }).where(and(eq(quotes.requestId, r.id), eq(quotes.status, "sent")));
      const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, r.businessId));
      await notify(tx, { userIds: [r.customerId], type: "request_expired", href: `/account/requests/${r.id}`, payload: { reference: r.reference }, dedupeKey: `request-expired:${r.id}` });
      await notify(tx, { userIds: members.map((m) => m.userId), type: "request_expired", href: `/pro/requests/${r.id}`, payload: { reference: r.reference }, dedupeKey: `request-expired:${r.id}` });
    }
    return rs.length;
  });
  return { expiredQuotes, expiredRequests };
}

/** Sends a reminder (customer + business) for confirmed reservations starting within 24 hours. */
export async function sendUpcomingReminders(now = new Date()) {
  return db.transaction(async (tx) => {
    const soon = new Date(now.getTime() + 24 * 3_600_000);
    const rs = await tx
      .update(reservations)
      .set({ reminderSentAt: now })
      .where(
        and(
          eq(reservations.status, "confirmed"),
          isNull(reservations.reminderSentAt),
          sql`${reservations.startsAt} > ${now.toISOString()}::timestamptz`,
          lt(reservations.startsAt, soon),
        ),
      )
      .returning({ id: reservations.id, customerId: reservations.customerId, businessId: reservations.businessId, reference: reservations.reference });
    for (const r of rs) {
      const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, r.businessId));
      await notify(tx, { userIds: [r.customerId], type: "reservation_reminder", href: `/account/reservations/${r.id}`, payload: { reference: r.reference }, email: "reservationReminder", dedupeKey: `reminder:${r.id}` });
      await notify(tx, { userIds: members.map((m) => m.userId), type: "reservation_reminder", href: `/pro/reservations/${r.id}`, payload: { reference: r.reference }, email: "reservationReminder", dedupeKey: `reminder:${r.id}` });
    }
    return rs.length;
  });
}

/** Applies the data retention policy. */
export async function applyRetention() {
  await db.execute(sql`DELETE FROM analytics_events WHERE created_at < now() - make_interval(days => ${RETENTION.analyticsDays})`);
  await db.execute(sql`DELETE FROM rate_limits WHERE window_start < now() - make_interval(hours => ${RETENTION.rateLimitHours})`);
  await db.execute(sql`DELETE FROM auth_rate_limits WHERE last_request < (extract(epoch from now()) * 1000 - 86400000)`);
  await db.execute(sql`DELETE FROM verifications WHERE expires_at < now() - interval '1 day'`);
  await db.execute(sql`DELETE FROM sessions WHERE expires_at < now()`);

  await withRls({ userId: null, context: "system" }, async (tx) => {
    await tx.execute(sql`DELETE FROM notifications WHERE created_at < now() - make_interval(days => ${RETENTION.notificationsDays})`);
    await tx.execute(sql`DELETE FROM conversations WHERE last_message_at < now() - make_interval(days => ${RETENTION.conversationsInactiveDays})`);
  });

  // Verification documents: removed 90 days after approval/rejection.
  const docs = await withRls({ userId: null, context: "system" }, async (tx) => {
    const cutoff = new Date(Date.now() - RETENTION.verificationDocumentsDays * 86_400_000);
    const stale = await tx
      .select({ id: verificationDocuments.id, key: verificationDocuments.storageKey })
      .from(verificationDocuments)
      .innerJoin(businesses, eq(businesses.id, verificationDocuments.businessId))
      .where(
        and(
          inArray(businesses.status, ["approved", "rejected"]),
          sql`coalesce(${businesses.approvedAt}, ${businesses.updatedAt}) < ${cutoff.toISOString()}::timestamptz`,
        ),
      );
    if (stale.length) await tx.delete(verificationDocuments).where(inArray(verificationDocuments.id, stale.map((d) => d.id)));
    return stale;
  });
  for (const d of docs) await storage().delete("private", d.key).catch(() => {});
  return { documentsDeleted: docs.length };
}

export async function runMaintenance() {
  const started = Date.now();
  const expired = await expireStaleRecords();
  const reminders = await sendUpcomingReminders();
  const retention = await applyRetention();
  const emails = await processEmailOutbox(200);
  const result = { ...expired, reminders, ...retention, emails, ms: Date.now() - started };
  logger.info("maintenance.completed", result);
  return result;
}

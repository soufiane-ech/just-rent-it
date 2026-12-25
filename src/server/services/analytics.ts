import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, type DbOrTx } from "../db";
import { analyticsEvents, products, rentalRequests } from "../db/schema";
import { env } from "../env";

type EventType = (typeof analyticsEvents.$inferInsert)["type"];

export type TrackInput = {
  type: EventType;
  businessId?: string | null;
  productId?: string | null;
  userId?: string | null;
  /** Random first-party visitor id (cookie). Hashed with a daily salt — never stored raw. */
  visitorId?: string | null;
  metadata?: Record<string, string | number | null>;
};

/** Daily-rotating, salted hash → de-duplicates views without enabling cross-day tracking. */
export function visitorHash(visitorId: string, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  return createHash("sha256").update(`${env().ANALYTICS_SALT}:${day}:${visitorId}`).digest("hex").slice(0, 32);
}

export async function trackInTx(tx: DbOrTx, input: TrackInput) {
  await tx
    .insert(analyticsEvents)
    .values({
      type: input.type,
      businessId: input.businessId ?? null,
      productId: input.productId ?? null,
      userId: input.userId ?? null,
      visitorHash: input.visitorId ? visitorHash(input.visitorId) : null,
      metadata: input.metadata ?? {},
    })
    .onConflictDoNothing();
}

export async function track(input: TrackInput) {
  await trackInTx(db, input).catch(() => {
    // Analytics must never break a user journey.
  });
}

/**
 * Professional overview metrics — all computed from real records.
 *  - responseRate: share of requests received in the last 90 days that got a business response
 *    (accepted, quoted, info requested or rejected) — null when no request was received.
 */
export async function businessOverview(businessId: string) {
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const since90 = new Date(Date.now() - 90 * 86_400_000);
  const [productCounts, requestCounts, reservationCounts, events, response, unavailable] = await Promise.all([
    db
      .select({ status: products.status, n: sql<number>`count(*)::int` })
      .from(products)
      .where(eq(products.businessId, businessId))
      .groupBy(products.status),
    db
      .select({ status: rentalRequests.status, n: sql<number>`count(*)::int` })
      .from(rentalRequests)
      .where(eq(rentalRequests.businessId, businessId))
      .groupBy(rentalRequests.status),
    db.execute<{ upcoming: number; active: number; confirmed30: number }>(sql`
      SELECT
        count(*) FILTER (WHERE status = 'confirmed' AND starts_at > now())::int AS upcoming,
        count(*) FILTER (WHERE status = 'in_progress')::int AS active,
        count(*) FILTER (WHERE created_at >= ${since30.toISOString()}::timestamptz AND status <> 'cancelled')::int AS confirmed30
      FROM reservations WHERE business_id = ${businessId}`),
    db
      .select({ type: analyticsEvents.type, n: sql<number>`count(*)::int` })
      .from(analyticsEvents)
      .where(and(eq(analyticsEvents.businessId, businessId), gte(analyticsEvents.createdAt, since30)))
      .groupBy(analyticsEvents.type),
    db.execute<{ total: number; responded: number }>(sql`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE responded_at IS NOT NULL)::int AS responded
        FROM rental_requests
       WHERE business_id = ${businessId} AND created_at >= ${since90.toISOString()}::timestamptz`),
    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM products p
       WHERE p.business_id = ${businessId} AND p.status = 'published'
         AND (p.total_quantity - p.unavailable_quantity
              - jri_product_peak_allocation(p.id, now(), now() + interval '1 minute')) <= 0`),
  ]);
  const byStatus = (rows: { status: string; n: number }[], s: string) => rows.find((r) => r.status === s)?.n ?? 0;
  const ev = (t: string) => events.find((e) => e.type === t)?.n ?? 0;
  const resp = response[0];
  return {
    activeProducts: byStatus(productCounts, "published"),
    draftProducts: byStatus(productCounts, "draft") + byStatus(productCounts, "rejected"),
    pendingReviewProducts: byStatus(productCounts, "pending_review"),
    pendingRequests: byStatus(requestCounts, "pending") + byStatus(requestCounts, "info_requested"),
    quotedRequests: byStatus(requestCounts, "quoted"),
    upcomingReservations: Number(reservationCounts[0]?.upcoming ?? 0),
    activeRentals: Number(reservationCounts[0]?.active ?? 0),
    confirmedLast30: Number(reservationCounts[0]?.confirmed30 ?? 0),
    unavailableNow: Number(unavailable[0]?.n ?? 0),
    views30: ev("product_view") + ev("business_view"),
    inquiries30: ev("request_submitted") + ev("quote_requested"),
    contactClicks30: ev("whatsapp_click") + ev("phone_click"),
    responseRate: resp && Number(resp.total) > 0 ? Math.round((Number(resp.responded) / Number(resp.total)) * 100) : null,
  };
}

/** Daily product views for the last N days (sparse days are zero-filled by the UI). */
export async function businessDailyViews(businessId: string, days = 30) {
  return db.execute<{ day: string; views: number; inquiries: number }>(sql`
    SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Africa/Casablanca'), 'YYYY-MM-DD') AS day,
           count(*) FILTER (WHERE type IN ('product_view','business_view'))::int AS views,
           count(*) FILTER (WHERE type IN ('request_submitted','quote_requested'))::int AS inquiries
      FROM analytics_events
     WHERE business_id = ${businessId} AND created_at >= now() - make_interval(days => ${days})
     GROUP BY 1 ORDER BY 1`);
}

export async function topProducts(businessId: string, limit = 5) {
  return db.execute<{ id: string; title: string; views: number; requests: number }>(sql`
    SELECT p.id, p.title,
           count(e.id) FILTER (WHERE e.type = 'product_view')::int AS views,
           count(e.id) FILTER (WHERE e.type IN ('request_submitted','quote_requested'))::int AS requests
      FROM products p
      LEFT JOIN analytics_events e ON e.product_id = p.id AND e.created_at >= now() - interval '30 days'
     WHERE p.business_id = ${businessId} AND p.status = 'published'
     GROUP BY p.id ORDER BY views DESC, requests DESC LIMIT ${limit}`);
}

/**
 * Platform metrics (admin). Definitions:
 *  - customers: non-deleted users with account type "customer"
 *  - businesses / approved: business rows / rows in status approved
 *  - activeUsers30: distinct users with a session updated in the last 30 days
 *  - requestToReservation: confirmed requests ÷ all closed requests over 90 days
 */
export async function platformMetrics() {
  const [counts] = await db.execute<Record<string, number>>(sql`
    SELECT
      (SELECT count(*) FROM users WHERE deleted_at IS NULL AND account_type = 'customer')::int AS customers,
      (SELECT count(*) FROM users WHERE deleted_at IS NULL AND account_type = 'professional')::int AS professionals,
      (SELECT count(*) FROM businesses)::int AS businesses,
      (SELECT count(*) FROM businesses WHERE status = 'approved')::int AS approved_businesses,
      (SELECT count(*) FROM businesses WHERE status IN ('submitted','under_review'))::int AS pending_businesses,
      (SELECT count(*) FROM products p JOIN businesses b ON b.id = p.business_id WHERE p.status = 'published' AND b.status = 'approved')::int AS published_products,
      (SELECT count(*) FROM products WHERE status = 'pending_review')::int AS pending_products,
      (SELECT count(*) FROM rental_requests)::int AS requests,
      (SELECT count(*) FROM rental_requests WHERE created_at >= now() - interval '30 days')::int AS requests30,
      (SELECT count(*) FROM reservations WHERE status <> 'cancelled')::int AS reservations,
      (SELECT count(*) FROM reservations WHERE status <> 'cancelled' AND created_at >= now() - interval '30 days')::int AS reservations30,
      (SELECT count(DISTINCT user_id) FROM sessions WHERE updated_at >= now() - interval '30 days')::int AS active_users30,
      (SELECT count(*) FROM reports WHERE status IN ('open','in_review'))::int AS open_reports,
      (SELECT count(*) FILTER (WHERE status = 'confirmed')::float / NULLIF(count(*) FILTER (WHERE status IN ('confirmed','rejected','cancelled','expired')), 0)
         FROM rental_requests WHERE created_at >= now() - interval '90 days') AS request_to_reservation
  `);
  const [byCity, byCategory] = await Promise.all([
    db.execute<{ name: string; n: number }>(sql`
      SELECT ci.name_fr AS name, count(*)::int AS n FROM products p
        JOIN businesses b ON b.id = p.business_id AND b.status = 'approved'
        JOIN cities ci ON ci.id = p.city_id
       WHERE p.status = 'published' GROUP BY ci.name_fr ORDER BY n DESC LIMIT 12`),
    db.execute<{ name: string; n: number }>(sql`
      SELECT coalesce(pc.name_fr, c.name_fr) AS name, count(*)::int AS n FROM products p
        JOIN businesses b ON b.id = p.business_id AND b.status = 'approved'
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN categories pc ON pc.id = c.parent_id
       WHERE p.status = 'published' GROUP BY 1 ORDER BY n DESC LIMIT 12`),
  ]);
  return { counts: counts ?? {}, byCity, byCategory };
}


import "server-only";
import { REVIEW_WINDOW_DAYS } from "@/domain/reviews";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { db, type DbOrTx } from "../db";
import { businesses, businessMembers, reservationItems, reservations, reviews, users } from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { kickEmailOutbox, notify } from "./notifications";

/** A completed platform reservation can be reviewed by its customer within this window. */
export { REVIEW_WINDOW_DAYS };

/** Aggregates are computed ONLY from published reviews and stored for fast listing. */
export async function recomputeRatings(tx: DbOrTx, businessId: string, productId: string | null) {
  await tx.execute(sql`
    UPDATE businesses SET
      rating_avg = (SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE business_id = ${businessId} AND status = 'published'),
      rating_count = (SELECT count(*) FROM reviews WHERE business_id = ${businessId} AND status = 'published')
    WHERE id = ${businessId}`);
  if (productId) {
    await tx.execute(sql`
      UPDATE products SET
        rating_avg = (SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE product_id = ${productId} AND status = 'published'),
        rating_count = (SELECT count(*) FROM reviews WHERE product_id = ${productId} AND status = 'published')
      WHERE id = ${productId}`);
  }
}

export async function listReviewEligibility(viewer: Viewer) {
  const since = new Date(Date.now() - REVIEW_WINDOW_DAYS * 86_400_000);
  return db
    .select({
      reservationId: reservations.id,
      reference: reservations.reference,
      completedAt: reservations.completedAt,
      businessName: businesses.name,
    })
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(reviews, eq(reviews.reservationId, reservations.id))
    .where(
      and(
        eq(reservations.customerId, viewer.id),
        eq(reservations.status, "completed"),
        gte(reservations.completedAt, since),
        isNull(reviews.id),
      ),
    )
    .orderBy(desc(reservations.completedAt));
}

export async function createReview(viewer: Viewer, reservationId: string, rating: number, body: string | null) {
  await enforceRateLimit("createReview", viewer.id);
  try {
    await db.transaction(async (tx) => {
      const [r] = await tx
        .select()
        .from(reservations)
        .where(and(eq(reservations.id, reservationId), eq(reservations.customerId, viewer.id)))
        .for("update");
      if (!r) throw new AppError("not_found");
      if (r.status !== "completed" || !r.completedAt) throw new AppError("not_eligible");
      if (r.completedAt.getTime() < Date.now() - REVIEW_WINDOW_DAYS * 86_400_000) throw new AppError("not_eligible");
      // Businesses (and their members) can never review themselves.
      const [member] = await tx
        .select({ userId: businessMembers.userId })
        .from(businessMembers)
        .where(and(eq(businessMembers.businessId, r.businessId), eq(businessMembers.userId, viewer.id)));
      if (member) throw new AppError("not_eligible");
      const [existing] = await tx.select({ id: reviews.id }).from(reviews).where(eq(reviews.reservationId, r.id));
      if (existing) throw new AppError("already_reviewed");
      const [item] = await tx.select({ productId: reservationItems.productId }).from(reservationItems).where(eq(reservationItems.reservationId, r.id)).limit(1);
      const [rev] = await tx
        .insert(reviews)
        .values({ reservationId: r.id, businessId: r.businessId, productId: item?.productId ?? null, customerId: viewer.id, rating, body })
        .returning({ id: reviews.id });
      await recomputeRatings(tx, r.businessId, item?.productId ?? null);
      const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, r.businessId));
      await notify(tx, {
        userIds: members.map((m) => m.userId),
        type: "review_new",
        href: "/pro/reviews",
        payload: { rating, reference: r.reference },
        dedupeKey: `review-new:${rev!.id}`,
      });
    });
  } catch (err) {
    throw mapDatabaseError(err)?.code === "conflict" ? new AppError("already_reviewed") : (mapDatabaseError(err) ?? err);
  }
  kickEmailOutbox();
}

/** Public business response. Businesses can respond but can never delete or hide a review. */
export async function respondToReview(ctx: BusinessContext, reviewId: string, response: string) {
  if (!ctx.can.message) throw new AppError("forbidden");
  await db.transaction(async (tx) => {
    const res = await tx
      .update(reviews)
      .set({ businessResponse: response, businessRespondedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(reviews.id, reviewId), eq(reviews.businessId, ctx.business.id)))
      .returning({ id: reviews.id, customerId: reviews.customerId });
    if (!res[0]) throw new AppError("not_found");
    await notify(tx, {
      userIds: [res[0].customerId],
      type: "review_response",
      href: "/account/reservations",
      payload: { businessName: ctx.business.name },
      dedupeKey: `review-response:${reviewId}`,
    });
  });
}

export async function adminSetReviewStatus(admin: Viewer, reviewId: string, status: "published" | "hidden", note: string | null) {
  if (status === "hidden" && !note) throw new AppError("validation", { note: "required" });
  await db.transaction(async (tx) => {
    const [rev] = await tx.select().from(reviews).where(eq(reviews.id, reviewId)).for("update");
    if (!rev) throw new AppError("not_found");
    await tx.update(reviews).set({ status, moderationNote: note, updatedAt: new Date() }).where(eq(reviews.id, reviewId));
    await recomputeRatings(tx, rev.businessId, rev.productId);
    await audit(
      { actorId: admin.id, actorRole: "admin", action: `review.${status}`, targetType: "review", targetId: reviewId, changes: { from: rev.status, to: status }, reason: note },
      tx,
    );
  });
}

/** Public display name: first name + initial (data minimisation). */
export function publicReviewerName(name: string | null) {
  if (!name) return null;
  const [first, ...rest] = name.trim().split(/\s+/);
  const initial = rest.length ? ` ${rest[rest.length - 1]!.charAt(0).toUpperCase()}.` : "";
  return `${first}${initial}`;
}

export async function listPublishedReviews(filter: { businessId?: string; productId?: string }, limit = 20) {
  const rows = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      body: reviews.body,
      createdAt: reviews.createdAt,
      businessResponse: reviews.businessResponse,
      businessRespondedAt: reviews.businessRespondedAt,
      customerName: users.name,
    })
    .from(reviews)
    .leftJoin(users, eq(users.id, reviews.customerId))
    .where(
      and(
        eq(reviews.status, "published"),
        filter.businessId ? eq(reviews.businessId, filter.businessId) : undefined,
        filter.productId ? eq(reviews.productId, filter.productId) : undefined,
      ),
    )
    .orderBy(desc(reviews.createdAt))
    .limit(limit);
  return rows.map(({ customerName, ...r }) => ({ ...r, author: publicReviewerName(customerName) }));
}

export async function listBusinessReviews(ctx: BusinessContext) {
  const rows = await db
    .select({ review: reviews, customerName: users.name, reference: reservations.reference })
    .from(reviews)
    .innerJoin(reservations, eq(reservations.id, reviews.reservationId))
    .leftJoin(users, eq(users.id, reviews.customerId))
    .where(eq(reviews.businessId, ctx.business.id))
    .orderBy(desc(reviews.createdAt))
    .limit(200);
  return rows.map((r) => ({ ...r, customerName: publicReviewerName(r.customerName) }));
}

export async function adminListReviews(status: "published" | "hidden" | undefined, page: number) {
  const pageSize = 25;
  const rows = await db
    .select({ review: reviews, businessName: businesses.name, customerName: users.name })
    .from(reviews)
    .innerJoin(businesses, eq(businesses.id, reviews.businessId))
    .leftJoin(users, eq(users.id, reviews.customerId))
    .where(status ? eq(reviews.status, status) : undefined)
    .orderBy(desc(reviews.createdAt))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

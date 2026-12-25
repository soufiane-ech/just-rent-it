import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { reservationMachine, type ReservationStatus } from "@/domain/state-machines";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { applyRls, db, type Tx, withRls } from "../db";
import { businesses, businessMembers, conversations, reservationItems, reservations, reviews, users } from "../db/schema";
import { AppError } from "../errors";
import { newReference } from "../references";
import { trackInTx } from "./analytics";
import { postSystemMessage } from "./messaging";
import { kickEmailOutbox, notify } from "./notifications";

export type NewReservation = {
  businessId: string;
  customerId: string;
  requestId: string | null;
  quoteId: string | null;
  startsAt: Date;
  endsAt: Date;
  totalCents: number | null;
  fulfillment: "pickup" | "delivery" | "either" | null;
  items: { productId: string; quantity: number; title: string; amountCents: number | null }[];
};

/**
 * Creates a confirmed reservation and its stock allocations INSIDE the caller's transaction.
 * The `enforce_product_capacity` trigger locks each product row and re-checks capacity, so two
 * concurrent confirmations can never overbook; the loser gets `insufficient_stock`.
 * Items are inserted in a stable order (product id) to avoid lock-order deadlocks.
 */
export async function createReservationTx(tx: Tx, input: NewReservation) {
  const [r] = await tx
    .insert(reservations)
    .values({
      reference: newReference("B"),
      businessId: input.businessId,
      customerId: input.customerId,
      requestId: input.requestId,
      quoteId: input.quoteId,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      totalCents: input.totalCents,
      fulfillment: input.fulfillment,
      status: "confirmed",
    })
    .returning({ id: reservations.id, reference: reservations.reference });
  const sorted = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId));
  for (const item of sorted) {
    await tx.insert(reservationItems).values({
      reservationId: r!.id,
      productId: item.productId,
      businessId: input.businessId,
      quantity: item.quantity,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      allocatesStock: true,
      productTitleSnapshot: item.title,
      amountCents: item.amountCents,
    });
  }
  await trackInTx(tx, { type: "reservation_confirmed", businessId: input.businessId, productId: sorted[0]?.productId ?? null, userId: input.customerId });
  return r!;
}

async function membersOf(tx: Tx, businessId: string) {
  const rows = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, businessId));
  return rows.map((r) => r.userId);
}

async function requestConversation(tx: Tx, requestId: string | null) {
  if (!requestId) return null;
  const [c] = await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.requestId, requestId)).limit(1);
  return c?.id ?? null;
}

type ReservationAction = "handover" | "return" | "cancel";

/** Business-side lifecycle actions (handover, return/completion, cancellation). */
export async function businessReservationAction(ctx: BusinessContext, reservationId: string, action: ReservationAction, reason: string | null) {
  if (!ctx.can.manageReservations) throw new AppError("forbidden");
  if (action === "cancel" && !reason) throw new AppError("validation", { reason: "required" });
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: ctx.viewer.id, context: "user" });
    const [r] = await tx
      .select()
      .from(reservations)
      .where(and(eq(reservations.id, reservationId), eq(reservations.businessId, ctx.business.id)))
      .for("update");
    if (!r) throw new AppError("not_found");
    const from = r.status as ReservationStatus;
    const to: ReservationStatus = action === "handover" ? "in_progress" : action === "return" ? "completed" : "cancelled";
    reservationMachine.assert(from, to, "business");
    const now = new Date();
    await tx
      .update(reservations)
      .set({
        status: to,
        updatedAt: now,
        ...(to === "in_progress" ? { handedOverAt: now } : {}),
        ...(to === "completed" ? { returnedAt: now, completedAt: now, handedOverAt: r.handedOverAt ?? now } : {}),
        ...(to === "cancelled" ? { cancelledAt: now, cancelledBy: ctx.viewer.id, cancellationReason: reason } : {}),
      })
      .where(and(eq(reservations.id, reservationId), eq(reservations.status, from)));
    if (to === "completed" || to === "cancelled") {
      // Returned or cancelled units are released immediately (early returns free stock).
      await tx.update(reservationItems).set({ allocatesStock: false }).where(eq(reservationItems.reservationId, reservationId));
    }
    const conv = await requestConversation(tx, r.requestId);
    if (conv) await postSystemMessage(tx, conv, ctx.viewer.id, `reservation_${to}`, r.reference);
    await notify(tx, {
      userIds: [r.customerId],
      type: to === "in_progress" ? "reservation_started" : to === "completed" ? "reservation_completed" : "reservation_cancelled",
      href: `/account/reservations/${r.id}`,
      payload: { reference: r.reference, businessName: ctx.business.name },
      email: to === "cancelled" ? "reservationCancelled" : undefined,
      dedupeKey: `reservation-${to}:${r.id}`,
    });
    if (to === "completed") {
      await notify(tx, {
        userIds: [r.customerId],
        type: "review_eligible",
        href: `/account/reservations/${r.id}`,
        payload: { reference: r.reference, businessName: ctx.business.name },
        email: "reviewInvitation",
        dedupeKey: `review-eligible:${r.id}`,
      });
    }
    await audit(
      { actorId: ctx.viewer.id, actorRole: "business", action: `reservation.${to}`, targetType: "reservation", targetId: r.id, changes: { from, to }, reason },
      tx,
    );
  });
  kickEmailOutbox();
}

/** Customers may cancel a confirmed reservation before it starts. */
export async function customerCancelReservation(viewer: Viewer, reservationId: string, reason: string | null) {
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: viewer.id, context: "user" });
    const [r] = await tx
      .select()
      .from(reservations)
      .where(and(eq(reservations.id, reservationId), eq(reservations.customerId, viewer.id)))
      .for("update");
    if (!r) throw new AppError("not_found");
    reservationMachine.assert(r.status as ReservationStatus, "cancelled", "customer");
    if (r.startsAt.getTime() <= Date.now()) throw new AppError("invalid_transition");
    const now = new Date();
    await tx
      .update(reservations)
      .set({ status: "cancelled", cancelledAt: now, cancelledBy: viewer.id, cancellationReason: reason, updatedAt: now })
      .where(and(eq(reservations.id, reservationId), eq(reservations.status, "confirmed")));
    await tx.update(reservationItems).set({ allocatesStock: false }).where(eq(reservationItems.reservationId, reservationId));
    const conv = await requestConversation(tx, r.requestId);
    if (conv) await postSystemMessage(tx, conv, viewer.id, "reservation_cancelled", r.reference);
    await notify(tx, {
      userIds: await membersOf(tx, r.businessId),
      type: "reservation_cancelled",
      href: `/pro/reservations/${r.id}`,
      payload: { reference: r.reference },
      email: "reservationCancelled",
      dedupeKey: `reservation-cancelled:${r.id}`,
    });
    await audit({ actorId: viewer.id, actorRole: "customer", action: "reservation.cancelled", targetType: "reservation", targetId: r.id, reason }, tx);
  });
  kickEmailOutbox();
}

export async function adminCancelReservation(admin: Viewer, reservationId: string, reason: string) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(reservations).where(eq(reservations.id, reservationId)).for("update");
    if (!r) throw new AppError("not_found");
    reservationMachine.assert(r.status as ReservationStatus, "cancelled", "admin");
    const now = new Date();
    await tx
      .update(reservations)
      .set({ status: "cancelled", cancelledAt: now, cancelledBy: admin.id, cancellationReason: reason, updatedAt: now })
      .where(eq(reservations.id, reservationId));
    await tx.update(reservationItems).set({ allocatesStock: false }).where(eq(reservationItems.reservationId, reservationId));
    await audit({ actorId: admin.id, actorRole: "admin", action: "reservation.cancelled", targetType: "reservation", targetId: r.id, reason }, tx);
  });
}

// --- Queries ----------------------------------------------------------------------------

const reservationListColumns = {
  id: reservations.id,
  reference: reservations.reference,
  status: reservations.status,
  startsAt: reservations.startsAt,
  endsAt: reservations.endsAt,
  totalCents: reservations.totalCents,
  businessName: businesses.name,
  businessSlug: businesses.slug,
  customerName: users.name,
  items: sql<{ title: string; quantity: number }[]>`(
    select coalesce(json_agg(json_build_object('title', ri.product_title_snapshot, 'quantity', ri.quantity) order by ri.product_title_snapshot), '[]'::json)
      from reservation_items ri where ri.reservation_id = ${reservations.id})`,
};

export type ReservationScope = "upcoming" | "ongoing" | "past" | "cancelled" | "all";

function scopeFilter(scope: ReservationScope) {
  switch (scope) {
    case "upcoming":
      return and(eq(reservations.status, "confirmed"));
    case "ongoing":
      return eq(reservations.status, "in_progress");
    case "past":
      return eq(reservations.status, "completed");
    case "cancelled":
      return eq(reservations.status, "cancelled");
    default:
      return undefined;
  }
}

export async function listBusinessReservations(ctx: BusinessContext, scope: ReservationScope) {
  return db
    .select(reservationListColumns)
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(users, eq(users.id, reservations.customerId))
    .where(and(eq(reservations.businessId, ctx.business.id), scopeFilter(scope)))
    .orderBy(scope === "past" || scope === "cancelled" ? desc(reservations.startsAt) : reservations.startsAt)
    .limit(200);
}

export async function listCustomerReservations(viewer: Viewer) {
  return db
    .select({ ...reservationListColumns, reviewId: reviews.id })
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(users, eq(users.id, reservations.customerId))
    .leftJoin(reviews, eq(reviews.reservationId, reservations.id))
    .where(eq(reservations.customerId, viewer.id))
    .orderBy(desc(reservations.startsAt))
    .limit(200);
}

/** Loads a reservation for its customer OR a member of its business — nobody else. */
export async function getReservationFor(viewer: Viewer, reservationId: string, side: "customer" | "business", businessId?: string) {
  const [r] = await db
    .select({
      reservation: reservations,
      businessName: businesses.name,
      businessSlug: businesses.slug,
      businessPhone: businesses.publicPhone,
      businessWhatsapp: businesses.whatsappPhone,
      businessAddress: businesses.address,
      customerName: users.name,
      customerEmail: users.email,
      customerPhone: users.phone,
    })
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(users, eq(users.id, reservations.customerId))
    .where(
      and(
        eq(reservations.id, reservationId),
        side === "customer" ? eq(reservations.customerId, viewer.id) : eq(reservations.businessId, businessId ?? "00000000-0000-0000-0000-000000000000"),
      ),
    )
    .limit(1);
  if (!r) return null;
  const [items, review] = await Promise.all([
    db.select().from(reservationItems).where(eq(reservationItems.reservationId, reservationId)),
    db.select().from(reviews).where(eq(reviews.reservationId, reservationId)).limit(1),
  ]);
  const requestId = r.reservation.requestId;
  const conversationId = requestId
    ? await withRls({ userId: viewer.id, context: "user" }, async (tx) => {
        const [c] = await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.requestId, requestId)).limit(1);
        return c?.id ?? null;
      })
    : null;
  return {
    ...r,
    // Private customer contact details are shown to the business only.
    customerEmail: side === "business" ? r.customerEmail : null,
    customerPhone: side === "business" ? r.customerPhone : null,
    items,
    review: review[0] ?? null,
    conversationId,
  };
}

export async function countReservationsByStatus(businessId: string) {
  const rows = await db
    .select({ status: reservations.status, n: sql<number>`count(*)::int` })
    .from(reservations)
    .where(and(eq(reservations.businessId, businessId), inArray(reservations.status, ["confirmed", "in_progress"])))
    .groupBy(reservations.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<ReservationStatus, number>>;
}

/** Admin lookup by reference (exact match), for dispute handling. */
export async function adminFindReservation(reference: string) {
  const ref = reference.trim().toUpperCase().slice(0, 40);
  if (!ref) return null;
  const [r] = await db
    .select({ ...reservationListColumns, businessId: reservations.businessId })
    .from(reservations)
    .innerJoin(businesses, eq(businesses.id, reservations.businessId))
    .leftJoin(users, eq(users.id, reservations.customerId))
    .where(eq(reservations.reference, ref))
    .limit(1);
  return r ?? null;
}

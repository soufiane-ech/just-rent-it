import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { estimateRental } from "@/domain/pricing";
import { OPEN_REQUEST_STATUSES, requestMachine, type RequestStatus } from "@/domain/state-machines";
import { DURATION, validateRentalInterval } from "@/domain/time";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { applyRls, db, type Tx, withRls } from "../db";
import {
  businesses,
  businessMembers,
  conversations,
  messages,
  productImages,
  productPrices,
  products,
  quoteItems,
  quotes,
  rentalRequests,
  reservations,
  users,
} from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { newReference } from "../references";
import { trackInTx } from "./analytics";
import { availableUnits } from "./availability";
import { ensureConversation, postSystemMessage } from "./messaging";
import { kickEmailOutbox, notify } from "./notifications";
import { createReservationTx } from "./reservations";

/** Without a business response, a request expires 7 days after submission or at its start time. */
export const REQUEST_RESPONSE_WINDOW_MS = 7 * DURATION.day;

export type RequestInput = {
  productId: string;
  type: "reservation" | "quote";
  quantity: number;
  startsAt: Date;
  endsAt: Date;
  fulfillment?: "pickup" | "delivery" | "either";
  message: string | null;
  idempotencyKey: string;
};

async function membersOf(tx: Tx, businessId: string) {
  const rows = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, businessId));
  return rows.map((r) => r.userId);
}

/**
 * Customer submits a rental request (or a quote request). This NEVER creates a reservation:
 * the business must accept it (or the customer must accept a quote).
 */
export async function createRentalRequest(viewer: Viewer, input: RequestInput) {
  await enforceRateLimit("createRequest", viewer.id);
  try {
    const result = await db.transaction(async (tx) => {
      await applyRls(tx, { userId: viewer.id, context: "user" });
      // Idempotency: a re-submitted form returns the original request.
      const [existing] = await tx
        .select({ id: rentalRequests.id })
        .from(rentalRequests)
        .where(and(eq(rentalRequests.customerId, viewer.id), eq(rentalRequests.idempotencyKey, input.idempotencyKey)));
      if (existing) return { id: existing.id, created: false };

      const [row] = await tx
        .select({ product: products, businessStatus: businesses.status, businessName: businesses.name })
        .from(products)
        .innerJoin(businesses, eq(businesses.id, products.businessId))
        .where(eq(products.id, input.productId));
      if (!row || row.product.status !== "published" || row.businessStatus !== "approved") throw new AppError("not_found");
      const p = row.product;
      const members = await membersOf(tx, p.businessId);
      if (members.includes(viewer.id)) throw new AppError("own_product");

      const intervalError = validateRentalInterval(input.startsAt, input.endsAt, { minRentalHours: p.minRentalHours });
      if (intervalError) throw new AppError("validation", { endsAt: intervalError });
      const capacity = p.totalQuantity - p.unavailableQuantity;
      if (input.quantity > capacity) throw new AppError("validation", { quantity: "max" });
      if (input.fulfillment === "delivery" && !p.deliveryAvailable) throw new AppError("validation", { fulfillment: "invalid" });
      if (input.fulfillment === "pickup" && !p.pickupAvailable) throw new AppError("validation", { fulfillment: "invalid" });

      const type = p.pricingMode === "quote" ? "quote" : input.type;
      if (type === "reservation") {
        const avail = await availableUnits(tx, p.id, input.startsAt, input.endsAt);
        if (!avail || avail.available < input.quantity) throw new AppError("insufficient_stock");
      }
      const prices = await tx.select({ unit: productPrices.unit, amountCents: productPrices.amountCents }).from(productPrices).where(eq(productPrices.productId, p.id));
      const estimate = p.pricingMode === "priced" ? estimateRental(prices, input.startsAt, input.endsAt, input.quantity, p.minRentalHours) : null;
      const expiresAt = new Date(Math.min(input.startsAt.getTime(), Date.now() + REQUEST_RESPONSE_WINDOW_MS));

      const [req] = await tx
        .insert(rentalRequests)
        .values({
          reference: newReference("R"),
          productId: p.id,
          businessId: p.businessId,
          customerId: viewer.id,
          type,
          status: "pending",
          quantity: input.quantity,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          fulfillment: input.fulfillment ?? null,
          message: input.message,
          productTitleSnapshot: p.title,
          priceSnapshot: prices,
          estimatedTotalCents: estimate?.totalCents ?? null,
          idempotencyKey: input.idempotencyKey,
          expiresAt,
        })
        .returning({ id: rentalRequests.id, reference: rentalRequests.reference });

      const conversationId = await ensureConversation(tx, { businessId: p.businessId, customerId: viewer.id, productId: p.id, requestId: req!.id });
      await postSystemMessage(tx, conversationId, viewer.id, type === "quote" ? "quote_requested" : "request_created", req!.reference);
      if (input.message) {
        await tx.insert(messages).values({ conversationId, senderId: viewer.id, kind: "user", body: input.message });
      }
      await notify(tx, {
        userIds: members,
        type: "request_new",
        href: `/pro/requests/${req!.id}`,
        payload: { reference: req!.reference, productTitle: p.title },
        email: "newRequest",
        dedupeKey: `request-new:${req!.id}`,
      });
      await trackInTx(tx, { type: type === "quote" ? "quote_requested" : "request_submitted", businessId: p.businessId, productId: p.id, userId: viewer.id });
      return { id: req!.id, created: true };
    });
    if (result.created) kickEmailOutbox();
    return result.id;
  } catch (err) {
    throw mapDatabaseError(err) ?? err;
  }
}

async function lockRequestForBusiness(tx: Tx, ctx: BusinessContext, requestId: string) {
  const [r] = await tx
    .select()
    .from(rentalRequests)
    .where(and(eq(rentalRequests.id, requestId), eq(rentalRequests.businessId, ctx.business.id)))
    .for("update");
  if (!r) throw new AppError("not_found");
  return r;
}

async function conversationOf(tx: Tx, requestId: string) {
  const [c] = await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.requestId, requestId)).limit(1);
  return c?.id ?? null;
}

/** Business response: accept (creates a reservation atomically), reject, or ask for information. */
export async function respondToRequest(ctx: BusinessContext, requestId: string, action: "accept" | "reject" | "request_info", note: string | null) {
  if (!ctx.can.respondToRequests) throw new AppError(ctx.business.status === "suspended" ? "business_suspended" : "business_not_approved");
  if ((action === "reject" || action === "request_info") && !note) throw new AppError("validation", { note: "required" });
  try {
    await db.transaction(async (tx) => {
      await applyRls(tx, { userId: ctx.viewer.id, context: "user" });
      const r = await lockRequestForBusiness(tx, ctx, requestId);
      const from = r.status as RequestStatus;
      const to: RequestStatus = action === "accept" ? "confirmed" : action === "reject" ? "rejected" : "info_requested";
      requestMachine.assert(from, to, "business");
      if (from === "quoted") throw new AppError("invalid_transition"); // an outstanding quote must be withdrawn first
      if (r.expiresAt.getTime() <= Date.now()) throw new AppError("request_closed");
      if (!r.customerId) throw new AppError("request_closed");
      const now = new Date();

      let reservationId: string | null = null;
      if (action === "accept") {
        if (r.estimatedTotalCents === null) throw new AppError("validation", { action: "quote_required" });
        const [p] = await tx.select({ status: products.status }).from(products).where(eq(products.id, r.productId));
        if (!p || p.status === "archived") throw new AppError("request_closed");
        const res = await createReservationTx(tx, {
          businessId: r.businessId,
          customerId: r.customerId,
          requestId: r.id,
          quoteId: null,
          startsAt: r.startsAt,
          endsAt: r.endsAt,
          totalCents: r.estimatedTotalCents,
          fulfillment: r.fulfillment,
          items: [{ productId: r.productId, quantity: r.quantity, title: r.productTitleSnapshot, amountCents: r.estimatedTotalCents }],
        });
        reservationId = res.id;
      }
      await tx
        .update(rentalRequests)
        .set({ status: to, businessNote: note, respondedAt: r.respondedAt ?? now, updatedAt: now })
        .where(and(eq(rentalRequests.id, r.id), eq(rentalRequests.status, from)));

      const conv = await conversationOf(tx, r.id);
      if (conv) {
        await postSystemMessage(tx, conv, ctx.viewer.id, `request_${to}`, r.reference);
        if (note) {
            await tx.insert(messages).values({ conversationId: conv, senderId: ctx.viewer.id, kind: "user", body: note });
        }
      }
      await notify(tx, {
        userIds: [r.customerId],
        type: to === "confirmed" ? "reservation_confirmed" : to === "rejected" ? "request_rejected" : "request_info_requested",
        href: reservationId ? `/account/reservations/${reservationId}` : `/account/requests/${r.id}`,
        payload: { reference: r.reference, businessName: ctx.business.name, productTitle: r.productTitleSnapshot },
        email: to === "confirmed" ? "reservationConfirmed" : "requestUpdate",
        dedupeKey: `request-${to}:${r.id}:${now.getTime()}`,
      });
      await audit(
        { actorId: ctx.viewer.id, actorRole: "business", action: `request.${to}`, targetType: "rental_request", targetId: r.id, changes: { from, to, reservationId } },
        tx,
      );
    });
  } catch (err) {
    throw mapDatabaseError(err) ?? err;
  }
  kickEmailOutbox();
}

export async function customerCancelRequest(viewer: Viewer, requestId: string) {
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: viewer.id, context: "user" });
    const [r] = await tx
      .select()
      .from(rentalRequests)
      .where(and(eq(rentalRequests.id, requestId), eq(rentalRequests.customerId, viewer.id)))
      .for("update");
    if (!r) throw new AppError("not_found");
    requestMachine.assert(r.status as RequestStatus, "cancelled", "customer");
    const now = new Date();
    await tx.update(rentalRequests).set({ status: "cancelled", updatedAt: now }).where(eq(rentalRequests.id, r.id));
    await tx.update(quotes).set({ status: "declined", respondedAt: now }).where(and(eq(quotes.requestId, r.id), eq(quotes.status, "sent")));
    const conv = await conversationOf(tx, r.id);
    if (conv) await postSystemMessage(tx, conv, viewer.id, "request_cancelled", r.reference);
    await notify(tx, {
      userIds: await membersOf(tx, r.businessId),
      type: "request_cancelled",
      href: `/pro/requests/${r.id}`,
      payload: { reference: r.reference },
      dedupeKey: `request-cancelled:${r.id}`,
    });
  });
}

// --- Queries --------------------------------------------------------------------------

const listColumns = {
  id: rentalRequests.id,
  reference: rentalRequests.reference,
  type: rentalRequests.type,
  status: rentalRequests.status,
  quantity: rentalRequests.quantity,
  startsAt: rentalRequests.startsAt,
  endsAt: rentalRequests.endsAt,
  estimatedTotalCents: rentalRequests.estimatedTotalCents,
  productTitle: rentalRequests.productTitleSnapshot,
  createdAt: rentalRequests.createdAt,
  expiresAt: rentalRequests.expiresAt,
  businessName: businesses.name,
  customerName: users.name,
  imageKey: sql<string | null>`(select storage_key from ${productImages} i where i.product_id = ${rentalRequests.productId} order by sort_order limit 1)`,
};

export async function listBusinessRequests(ctx: BusinessContext, filter: "open" | "closed" | "all") {
  return db
    .select(listColumns)
    .from(rentalRequests)
    .innerJoin(businesses, eq(businesses.id, rentalRequests.businessId))
    .leftJoin(users, eq(users.id, rentalRequests.customerId))
    .where(
      and(
        eq(rentalRequests.businessId, ctx.business.id),
        filter === "open"
          ? inArray(rentalRequests.status, OPEN_REQUEST_STATUSES)
          : filter === "closed"
            ? sql`${rentalRequests.status} NOT IN ('pending','info_requested','quoted')`
            : undefined,
      ),
    )
    .orderBy(desc(rentalRequests.createdAt))
    .limit(200);
}

export async function listCustomerRequests(viewer: Viewer) {
  return db
    .select(listColumns)
    .from(rentalRequests)
    .innerJoin(businesses, eq(businesses.id, rentalRequests.businessId))
    .leftJoin(users, eq(users.id, rentalRequests.customerId))
    .where(eq(rentalRequests.customerId, viewer.id))
    .orderBy(desc(rentalRequests.createdAt))
    .limit(200);
}

/** Request detail for its customer or for a member of its business. */
export async function getRequestFor(viewer: Viewer, requestId: string, side: "customer" | "business", businessId?: string) {
  const [row] = await db
    .select({
      request: rentalRequests,
      businessName: businesses.name,
      businessSlug: businesses.slug,
      businessStatus: businesses.status,
      customerName: users.name,
      productSlug: products.slug,
      productStatus: products.status,
      pricingMode: products.pricingMode,
    })
    .from(rentalRequests)
    .innerJoin(businesses, eq(businesses.id, rentalRequests.businessId))
    .innerJoin(products, eq(products.id, rentalRequests.productId))
    .leftJoin(users, eq(users.id, rentalRequests.customerId))
    .where(
      and(
        eq(rentalRequests.id, requestId),
        side === "customer"
          ? eq(rentalRequests.customerId, viewer.id)
          : eq(rentalRequests.businessId, businessId ?? "00000000-0000-0000-0000-000000000000"),
      ),
    )
    .limit(1);
  if (!row) return null;
  const quoteRows = await db.select().from(quotes).where(eq(quotes.requestId, requestId)).orderBy(desc(quotes.createdAt));
  const items = quoteRows.length
    ? await db.select().from(quoteItems).where(inArray(quoteItems.quoteId, quoteRows.map((q) => q.id))).orderBy(quoteItems.sortOrder)
    : [];
  const conversationId = await withRls({ userId: viewer.id, context: "user" }, async (tx) => conversationOf(tx, requestId));
  const [reservation] = await db.select({ id: reservations.id, status: reservations.status }).from(reservations).where(eq(reservations.requestId, requestId));
  return {
    ...row,
    quotes: quoteRows.map((q) => ({ ...q, items: items.filter((i) => i.quoteId === q.id) })),
    conversationId,
    reservation: reservation ?? null,
  };
}

export async function countOpenRequests(businessId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(rentalRequests)
    .where(and(eq(rentalRequests.businessId, businessId), inArray(rentalRequests.status, ["pending", "info_requested"])));
  return row?.n ?? 0;
}

import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { sumCents } from "@/domain/money";
import { quoteMachine, requestMachine, type QuoteStatus, type RequestStatus } from "@/domain/state-machines";
import { DURATION, validateRentalInterval } from "@/domain/time";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { applyRls, db, type Tx } from "../db";
import { businesses, businessMembers, conversations, products, quoteItems, quotes, rentalRequests } from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";
import { newReference } from "../references";
import { postSystemMessage } from "./messaging";
import { kickEmailOutbox, notify } from "./notifications";
import { createReservationTx } from "./reservations";

export type QuoteInput = {
  requestId: string;
  startsAt: Date;
  endsAt: Date;
  items: { productId: string; quantity: number; amount: number }[];
  fees: { label: string; amount: number }[];
  conditions: string | null;
  validDays: number;
};

async function conversationOf(tx: Tx, requestId: string) {
  const [c] = await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.requestId, requestId)).limit(1);
  return c?.id ?? null;
}

async function membersOf(tx: Tx, businessId: string) {
  const rows = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, businessId));
  return rows.map((r) => r.userId);
}

/**
 * Sends a quote for a request. The business sets the price and conditions explicitly; it may
 * propose alternative dates or quantities and include several of ITS OWN products.
 * A revised quote replaces (withdraws) the previous outstanding one.
 */
export async function sendQuote(ctx: BusinessContext, input: QuoteInput) {
  if (!ctx.can.respondToRequests) throw new AppError(ctx.business.status === "suspended" ? "business_suspended" : "business_not_approved");
  const intervalError = validateRentalInterval(input.startsAt, input.endsAt);
  if (intervalError) throw new AppError("validation", { endsAt: intervalError });

  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: ctx.viewer.id, context: "user" });
    const [r] = await tx
      .select()
      .from(rentalRequests)
      .where(and(eq(rentalRequests.id, input.requestId), eq(rentalRequests.businessId, ctx.business.id)))
      .for("update");
    if (!r) throw new AppError("not_found");
    const from = r.status as RequestStatus;
    requestMachine.assert(from, "quoted", "business");
    if (!r.customerId) throw new AppError("request_closed");

    // Products must belong to this business (tenant isolation) and be rentable.
    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const owned = await tx
      .select({ id: products.id, title: products.title, total: products.totalQuantity, unavailable: products.unavailableQuantity, status: products.status })
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.businessId, ctx.business.id)));
    if (owned.length !== productIds.length) throw new AppError("validation", { items: "invalid" });
    for (const item of input.items) {
      const p = owned.find((o) => o.id === item.productId)!;
      if (p.status === "archived") throw new AppError("validation", { items: "invalid" });
      if (item.quantity > p.total - p.unavailable) throw new AppError("validation", { items: "max" });
    }

    const now = new Date();
    const expiresAt = new Date(Math.min(now.getTime() + input.validDays * DURATION.day, input.startsAt.getTime()));
    if (expiresAt.getTime() <= now.getTime() + 60_000) throw new AppError("validation", { validDays: "too_short" });
    const total = sumCents([...input.items.map((i) => i.amount), ...input.fees.map((f) => f.amount)]);

    if (from === "quoted") {
      await tx.update(quotes).set({ status: "withdrawn", respondedAt: now }).where(and(eq(quotes.requestId, r.id), eq(quotes.status, "sent")));
    }
    const [q] = await tx
      .insert(quotes)
      .values({
        reference: newReference("Q"),
        requestId: r.id,
        businessId: ctx.business.id,
        customerId: r.customerId,
        status: "sent",
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        totalCents: total,
        conditions: input.conditions,
        expiresAt,
        createdBy: ctx.viewer.id,
      })
      .returning({ id: quotes.id, reference: quotes.reference });
    await tx.insert(quoteItems).values([
      ...input.items.map((i, idx) => ({
        quoteId: q!.id,
        kind: "product" as const,
        productId: i.productId,
        label: owned.find((o) => o.id === i.productId)!.title,
        quantity: i.quantity,
        amountCents: i.amount,
        sortOrder: idx,
      })),
      ...input.fees.map((f, idx) => ({
        quoteId: q!.id,
        kind: "fee" as const,
        productId: null,
        label: f.label,
        quantity: 1,
        amountCents: f.amount,
        sortOrder: 100 + idx,
      })),
    ]);
    await tx
      .update(rentalRequests)
      .set({ status: "quoted", respondedAt: r.respondedAt ?? now, updatedAt: now })
      .where(and(eq(rentalRequests.id, r.id), eq(rentalRequests.status, from)));
    const conv = await conversationOf(tx, r.id);
    if (conv) await postSystemMessage(tx, conv, ctx.viewer.id, "quote_sent", q!.reference);
    await notify(tx, {
      userIds: [r.customerId],
      type: "quote_new",
      href: `/account/requests/${r.id}`,
      payload: { reference: q!.reference, businessName: ctx.business.name },
      email: "newQuote",
      dedupeKey: `quote-new:${q!.id}`,
    });
    await audit({ actorId: ctx.viewer.id, actorRole: "business", action: "quote.sent", targetType: "quote", targetId: q!.id, changes: { requestId: r.id, totalCents: total } }, tx);
  });
  kickEmailOutbox();
}

export async function withdrawQuote(ctx: BusinessContext, quoteId: string) {
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: ctx.viewer.id, context: "user" });
    const [q] = await tx.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.businessId, ctx.business.id))).for("update");
    if (!q) throw new AppError("not_found");
    quoteMachine.assert(q.status as QuoteStatus, "withdrawn", "business");
    const now = new Date();
    await tx.update(quotes).set({ status: "withdrawn", respondedAt: now }).where(and(eq(quotes.id, q.id), eq(quotes.status, "sent")));
    await tx
      .update(rentalRequests)
      .set({ status: "pending", updatedAt: now })
      .where(and(eq(rentalRequests.id, q.requestId), eq(rentalRequests.status, "quoted")));
    const conv = await conversationOf(tx, q.requestId);
    if (conv) await postSystemMessage(tx, conv, ctx.viewer.id, "quote_withdrawn", q.reference);
    await notify(tx, {
      userIds: [q.customerId],
      type: "quote_withdrawn",
      href: `/account/requests/${q.requestId}`,
      payload: { reference: q.reference },
      dedupeKey: `quote-withdrawn:${q.id}`,
    });
  });
}

/**
 * Customer accepts a quote → a CONFIRMED reservation is created in the same transaction.
 * Stock is re-checked atomically by the database; if it is no longer available, nothing changes
 * and the customer receives `insufficient_stock`.
 */
export async function acceptQuote(viewer: Viewer, quoteId: string) {
  try {
    const reservationId = await db.transaction(async (tx) => {
      await applyRls(tx, { userId: viewer.id, context: "user" });
      const [q] = await tx.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.customerId, viewer.id))).for("update");
      if (!q) throw new AppError("not_found");
      quoteMachine.assert(q.status as QuoteStatus, "accepted", "customer");
      if (q.expiresAt.getTime() <= Date.now()) throw new AppError("quote_expired");
      const [r] = await tx.select().from(rentalRequests).where(eq(rentalRequests.id, q.requestId)).for("update");
      if (!r) throw new AppError("not_found");
      requestMachine.assert(r.status as RequestStatus, "confirmed", "customer");
      const [b] = await tx.select({ status: businesses.status, name: businesses.name }).from(businesses).where(eq(businesses.id, q.businessId));
      if (b?.status !== "approved") throw new AppError("business_suspended");
      const items = await tx.select().from(quoteItems).where(eq(quoteItems.quoteId, q.id));
      const productItems = items.filter((i) => i.kind === "product" && i.productId);
      const now = new Date();
      const res = await createReservationTx(tx, {
        businessId: q.businessId,
        customerId: viewer.id,
        requestId: r.id,
        quoteId: q.id,
        startsAt: q.startsAt,
        endsAt: q.endsAt,
        totalCents: q.totalCents,
        fulfillment: r.fulfillment,
        items: productItems.map((i) => ({ productId: i.productId!, quantity: i.quantity, title: i.label, amountCents: i.amountCents })),
      });
      await tx.update(quotes).set({ status: "accepted", respondedAt: now }).where(and(eq(quotes.id, q.id), eq(quotes.status, "sent")));
      await tx
        .update(rentalRequests)
        .set({ status: "confirmed", updatedAt: now })
        .where(and(eq(rentalRequests.id, r.id), eq(rentalRequests.status, "quoted")));
      const conv = await conversationOf(tx, r.id);
      if (conv) await postSystemMessage(tx, conv, viewer.id, "quote_accepted", q.reference);
      const members = await membersOf(tx, q.businessId);
      await notify(tx, {
        userIds: members,
        type: "quote_accepted",
        href: `/pro/reservations/${res.id}`,
        payload: { reference: q.reference, reservationReference: res.reference },
        email: "quoteAccepted",
        dedupeKey: `quote-accepted:${q.id}`,
      });
      await notify(tx, {
        userIds: [viewer.id],
        type: "reservation_confirmed",
        href: `/account/reservations/${res.id}`,
        payload: { reference: res.reference, businessName: b.name },
        dedupeKey: `reservation-confirmed:${res.id}`,
      });
      await audit({ actorId: viewer.id, actorRole: "customer", action: "quote.accepted", targetType: "quote", targetId: q.id, changes: { reservationId: res.id } }, tx);
      return res.id;
    });
    kickEmailOutbox();
    return reservationId;
  } catch (err) {
    throw mapDatabaseError(err) ?? err;
  }
}

export async function declineQuote(viewer: Viewer, quoteId: string) {
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: viewer.id, context: "user" });
    const [q] = await tx.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.customerId, viewer.id))).for("update");
    if (!q) throw new AppError("not_found");
    quoteMachine.assert(q.status as QuoteStatus, "declined", "customer");
    const now = new Date();
    await tx.update(quotes).set({ status: "declined", respondedAt: now }).where(and(eq(quotes.id, q.id), eq(quotes.status, "sent")));
    // The request returns to negotiation: the business may send a new quote or close it.
    await tx
      .update(rentalRequests)
      .set({ status: "pending", updatedAt: now })
      .where(and(eq(rentalRequests.id, q.requestId), eq(rentalRequests.status, "quoted")));
    const conv = await conversationOf(tx, q.requestId);
    if (conv) await postSystemMessage(tx, conv, viewer.id, "quote_declined", q.reference);
    await notify(tx, {
      userIds: await membersOf(tx, q.businessId),
      type: "quote_declined",
      href: `/pro/requests/${q.requestId}`,
      payload: { reference: q.reference },
      email: "quoteDeclined",
      dedupeKey: `quote-declined:${q.id}`,
    });
  });
  kickEmailOutbox();
}

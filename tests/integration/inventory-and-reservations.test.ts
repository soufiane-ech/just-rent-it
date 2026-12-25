import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { availabilityBlocks, products, quotes, rentalRequests, reservationItems, reservations } from "@/server/db/schema";
import { availableUnits, createBlock } from "@/server/services/availability";
import { acceptQuote, declineQuote, sendQuote } from "@/server/services/quotes";
import { createRentalRequest, customerCancelRequest, respondToRequest } from "@/server/services/requests";
import { businessReservationAction, customerCancelReservation } from "@/server/services/reservations";
import { expireStaleRecords } from "@/server/services/maintenance";
import {
  createBusiness,
  createProduct,
  createReferenceData,
  createUser,
  days,
  errorCode,
  idem,
  resetDatabase,
} from "../support/factories";

process.env.JRI_DISABLE_APP_RATE_LIMIT = "true";

let ref: { cityId: string; categoryId: string };

beforeAll(async () => {
  await resetDatabase();
});

beforeEach(async () => {
  const { city, category } = await createReferenceData();
  ref = { cityId: city.id, categoryId: category.id };
});

async function request(customer: Awaited<ReturnType<typeof createUser>>, productId: string, start: Date, end: Date, quantity = 1, type: "reservation" | "quote" = "reservation") {
  return createRentalRequest(customer, { productId, type, quantity, startsAt: start, endsAt: end, message: null, idempotencyKey: idem() });
}

describe("rental request → reservation", () => {
  it("a request is never a reservation until the business accepts it", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 2 });
    const customer = await createUser();
    const requestId = await request(customer, product.id, days(2), days(4));
    const [before] = await db.select().from(reservations).where(eq(reservations.requestId, requestId));
    expect(before).toBeUndefined();
    const [r] = await db.select().from(rentalRequests).where(eq(rentalRequests.id, requestId));
    expect(r!.status).toBe("pending");
    expect(r!.estimatedTotalCents).toBe(20000); // 2 days × 100 MAD, computed server-side

    await respondToRequest(ctx, requestId, "accept", null);
    const [res] = await db.select().from(reservations).where(eq(reservations.requestId, requestId));
    expect(res!.status).toBe("confirmed");
    const avail = await availableUnits(db, product.id, days(2), days(4));
    expect(avail!.available).toBe(1);
  });

  it("idempotency key returns the original request", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 5 });
    const customer = await createUser();
    const key = idem();
    const input = { productId: product.id, type: "reservation" as const, quantity: 1, startsAt: days(2), endsAt: days(3), message: null, idempotencyKey: key };
    const a = await createRentalRequest(customer, input);
    const b = await createRentalRequest(customer, input);
    expect(a).toBe(b);
  });

  it("rejects requests for the business's own product and invalid intervals", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref);
    expect(await errorCode(request(owner, product.id, days(2), days(3)))).toBe("own_product");
    const customer = await createUser();
    expect(await errorCode(request(customer, product.id, days(3), days(2)))).toBe("validation");
    expect(await errorCode(request(customer, product.id, days(-3), days(-2)))).toBe("validation");
    expect(await errorCode(request(customer, product.id, days(2), days(3), 2))).toBe("validation");
  });
});

describe("concurrency: no overbooking", () => {
  it("10 simultaneous acceptances for the last unit → exactly one reservation", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 1 });
    const requestIds: string[] = [];
    for (let i = 0; i < 10; i++) {
      // Quote-type requests skip the submission-time availability pre-check.
      const c = await createUser();
      requestIds.push(await request(c, product.id, days(5), days(6), 1, "quote"));
    }
    // Turn them into reservation-type requests so the business can accept them directly.
    await db.update(rentalRequests).set({ type: "reservation" }).where(eq(rentalRequests.productId, product.id));
    const results = await Promise.allSettled(requestIds.map((id) => respondToRequest(ctx, id, "accept", null)));
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed.every((f) => (f.reason as { code?: string }).code === "insufficient_stock")).toBe(true);
    const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(reservationItems).where(eq(reservationItems.productId, product.id));
    expect(count!.n).toBe(1);
  });

  it("simultaneous quote acceptances compete for stock atomically", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 3 });
    const customers = await Promise.all([createUser(), createUser()]);
    const quoteIds: string[] = [];
    for (const c of customers) {
      const rid = await request(c, product.id, days(10), days(12), 2, "quote");
      await sendQuote(ctx, { requestId: rid, startsAt: days(10), endsAt: days(12), items: [{ productId: product.id, quantity: 2, amount: 50000 }], fees: [{ label: "Livraison", amount: 10000 }], conditions: null, validDays: 3 });
      const [q] = await db.select().from(quotes).where(eq(quotes.requestId, rid));
      expect(q!.totalCents).toBe(60000);
      quoteIds.push(q!.id);
    }
    const results = await Promise.allSettled(quoteIds.map((id, i) => acceptQuote(customers[i]!, id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const loser = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((loser.reason as { code?: string }).code).toBe("insufficient_stock");
    // The losing quote is still open (nothing partially applied).
    const statuses = await db.select({ s: quotes.status }).from(quotes).where(eq(quotes.businessId, ctx.business.id));
    expect(statuses.map((s) => s.s).sort()).toEqual(["accepted", "sent"]);
  });

  it("uses peak allocation: consecutive rentals share a unit", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 1 });
    const a = await request(await createUser(), product.id, days(20), days(22));
    await respondToRequest(ctx, a, "accept", null);
    const b = await request(await createUser(), product.id, days(22), days(24));
    await respondToRequest(ctx, b, "accept", null);
    expect((await availableUnits(db, product.id, days(21), days(23)))!.available).toBe(0);
    expect((await availableUnits(db, product.id, days(24), days(25)))!.available).toBe(1);
  });
});

describe("availability blocks & capacity", () => {
  it("external reservations reduce availability and cannot overbook", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 100 });
    await createBlock(ctx, { productId: product.id, kind: "external_reservation", quantity: 60, startsAt: days(3), endsAt: days(4), note: "Mariage — client direct" });
    expect((await availableUnits(db, product.id, days(3), days(4)))!.available).toBe(40);
    const customer = await createUser();
    expect(await errorCode(request(customer, product.id, days(3), days(4), 41))).toBe("insufficient_stock");
    const rid = await request(customer, product.id, days(3), days(4), 40);
    await respondToRequest(ctx, rid, "accept", null);
    expect(
      await errorCode(createBlock(ctx, { productId: product.id, kind: "maintenance", quantity: 1, startsAt: days(3), endsAt: days(4), note: null })),
    ).toBe("insufficient_stock");
  });

  it("cannot lower capacity below committed future allocations (DB trigger)", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 5 });
    const rid = await request(await createUser(), product.id, days(3), days(4), 4);
    await respondToRequest(ctx, rid, "accept", null);
    await expect(db.update(products).set({ totalQuantity: 3 }).where(eq(products.id, product.id))).rejects.toThrow();
    await db.update(products).set({ totalQuantity: 4 }).where(eq(products.id, product.id));
  });

  it("blocks of another business's product are rejected", async () => {
    const ctxA = await createBusiness(await createUser({ accountType: "professional" }), ref.cityId);
    const ctxB = await createBusiness(await createUser({ accountType: "professional" }), ref.cityId);
    const productA = await createProduct(ctxA, ref);
    expect(await errorCode(createBlock(ctxB, { productId: productA.id, kind: "blocked", quantity: 1, startsAt: days(1), endsAt: days(2), note: null }))).toBe("not_found");
    // Even a direct insert is refused by the cross-business trigger.
    await expect(
      db.insert(availabilityBlocks).values({ productId: productA.id, businessId: ctxB.business.id, kind: "blocked", quantity: 1, startsAt: days(1), endsAt: days(2) }),
    ).rejects.toThrow();
  });
});

describe("state machine enforcement (server-side)", () => {
  it("rejects invalid transitions and stale operations", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 3 });
    const customer = await createUser();
    const rid = await request(customer, product.id, days(2), days(3));
    await respondToRequest(ctx, rid, "reject", "Indisponible à cette date");
    expect(await errorCode(respondToRequest(ctx, rid, "accept", null))).toBe("TransitionError");
    expect(await errorCode(customerCancelRequest(customer, rid))).toBe("TransitionError");

    const rid2 = await request(customer, product.id, days(2), days(3));
    await respondToRequest(ctx, rid2, "accept", null);
    const [res] = await db.select().from(reservations).where(eq(reservations.requestId, rid2));
    expect(await errorCode(businessReservationAction(ctx, res!.id, "return", null))).toBe("no_error"); // confirmed → completed
    expect(await errorCode(businessReservationAction(ctx, res!.id, "handover", null))).toBe("TransitionError");
    expect(await errorCode(customerCancelReservation(customer, res!.id, null))).toBe("TransitionError");
    // Completed rentals release stock immediately.
    expect((await availableUnits(db, product.id, days(2), days(3)))!.available).toBe(3);
  });

  it("expired quotes cannot be accepted and declined quotes reopen negotiation", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref, { totalQuantity: 3, pricingMode: "quote" });
    const customer = await createUser();
    const rid = await request(customer, product.id, days(5), days(6));
    await sendQuote(ctx, { requestId: rid, startsAt: days(5), endsAt: days(7), items: [{ productId: product.id, quantity: 2, amount: 90000 }], fees: [], conditions: "Caution 500 MAD", validDays: 2 });
    let [q] = await db.select().from(quotes).where(eq(quotes.requestId, rid));
    await declineQuote(customer, q!.id);
    const [r] = await db.select().from(rentalRequests).where(eq(rentalRequests.id, rid));
    expect(r!.status).toBe("pending");

    await sendQuote(ctx, { requestId: rid, startsAt: days(5), endsAt: days(7), items: [{ productId: product.id, quantity: 2, amount: 80000 }], fees: [], conditions: null, validDays: 2 });
    [q] = await db.select().from(quotes).where(sql`${quotes.requestId} = ${rid} AND ${quotes.status} = 'sent'`);
    await db.update(quotes).set({ expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 5000) }).where(eq(quotes.id, q!.id));
    expect(await errorCode(acceptQuote(customer, q!.id))).toBe("quote_expired");
    await expireStaleRecords();
    const [after] = await db.select().from(quotes).where(eq(quotes.id, q!.id));
    expect(after!.status).toBe("expired");
  });

  it("suspended businesses cannot respond to requests", async () => {
    const owner = await createUser({ accountType: "professional" });
    const ctx = await createBusiness(owner, ref.cityId);
    const product = await createProduct(ctx, ref);
    const rid = await request(await createUser(), product.id, days(2), days(3));
    const suspended = { ...ctx, business: { ...ctx.business, status: "suspended" as const }, can: { ...ctx.can, respondToRequests: false } };
    expect(await errorCode(respondToRequest(suspended, rid, "accept", null))).toBe("business_suspended");
  });
});

import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, withRls } from "@/server/db";
import { auditLogs, conversations, messages, notifications, quotes, reservations, sessions, users } from "@/server/db/schema";
import { adminSetUserSuspended } from "@/server/services/admin";
import { getBusinessProduct, updateProduct } from "@/server/services/products";
import { getConversation, listConversations, sendMessage } from "@/server/services/messaging";
import { acceptQuote, sendQuote } from "@/server/services/quotes";
import { createRentalRequest, getRequestFor, respondToRequest } from "@/server/services/requests";
import { customerCancelReservation, getReservationFor } from "@/server/services/reservations";
import { createReview } from "@/server/services/reviews";
import { businessReservationAction } from "@/server/services/reservations";
import { createReport } from "@/server/services/reports";
import { createBusiness, createProduct, createReferenceData, createUser, days, errorCode, idem, resetDatabase } from "../support/factories";

process.env.JRI_DISABLE_APP_RATE_LIMIT = "true";

let ref: { cityId: string; categoryId: string };
beforeAll(async () => resetDatabase());
beforeEach(async () => {
  const { city, category } = await createReferenceData();
  ref = { cityId: city.id, categoryId: category.id };
});

async function scenario() {
  const ownerA = await createUser({ accountType: "professional" });
  const ownerB = await createUser({ accountType: "professional" });
  const ctxA = await createBusiness(ownerA, ref.cityId);
  const ctxB = await createBusiness(ownerB, ref.cityId);
  const productA = await createProduct(ctxA, ref, { totalQuantity: 5 });
  const productB = await createProduct(ctxB, ref, { totalQuantity: 5 });
  const customer1 = await createUser();
  const customer2 = await createUser();
  const requestId = await createRentalRequest(customer1, {
    productId: productA.id,
    type: "reservation",
    quantity: 1,
    startsAt: days(3),
    endsAt: days(4),
    message: "Bonjour, est-ce disponible ?",
    idempotencyKey: idem(),
  });
  return { ownerA, ownerB, ctxA, ctxB, productA, productB, customer1, customer2, requestId };
}

describe("cross-business isolation", () => {
  it("a business cannot read or act on another business's data", async () => {
    const s = await scenario();
    expect(await getRequestFor(s.ownerB, s.requestId, "business", s.ctxB.business.id)).toBeNull();
    expect(await errorCode(respondToRequest(s.ctxB, s.requestId, "accept", null))).toBe("not_found");
    expect(await getBusinessProduct(s.ctxB, s.productA.id)).toBeNull();
    const input = {
      title: "Hijack",
      description: "Attempt to edit another business's listing.",
      categoryId: ref.categoryId,
      cityId: ref.cityId,
      pricingMode: "priced" as const,
      priceHour: null,
      priceDay: 100,
      priceWeek: null,
      totalQuantity: 1,
      unavailableQuantity: 0,
      minRentalHours: null,
      deposit: null,
      rentalConditions: null,
      pickupAvailable: true,
      deliveryAvailable: false,
      deliveryInfo: null,
    };
    expect(await errorCode(updateProduct(s.ctxB, s.productA.id, input, {}))).toBe("not_found");
    // Quote items must be the quoting business's own products.
    await respondToRequest(s.ctxA, s.requestId, "request_info", "Pour quel événement ?");
    expect(
      await errorCode(
        sendQuote(s.ctxA, { requestId: s.requestId, startsAt: days(3), endsAt: days(4), items: [{ productId: s.productB.id, quantity: 1, amount: 100 }], fees: [], conditions: null, validDays: 2 }),
      ),
    ).toBe("validation");
  });
});

describe("customer-to-customer isolation", () => {
  it("a customer cannot see or act on another customer's request, quote or reservation", async () => {
    const s = await scenario();
    expect(await getRequestFor(s.customer2, s.requestId, "customer")).toBeNull();
    await sendQuote(s.ctxA, { requestId: s.requestId, startsAt: days(3), endsAt: days(4), items: [{ productId: s.productA.id, quantity: 1, amount: 15000 }], fees: [], conditions: null, validDays: 2 });
    const [q] = await db.select().from(quotes).where(eq(quotes.requestId, s.requestId));
    expect(await errorCode(acceptQuote(s.customer2, q!.id))).toBe("not_found");
    await acceptQuote(s.customer1, q!.id);
    const [r] = await db.select().from(reservations).where(eq(reservations.requestId, s.requestId));
    expect(await getReservationFor(s.customer2, r!.id, "customer")).toBeNull();
    expect(await errorCode(customerCancelReservation(s.customer2, r!.id, null))).toBe("not_found");
    // The business sees the customer's contact details; the customer view never leaks other data.
    const forBusiness = await getReservationFor(s.ownerA, r!.id, "business", s.ctxA.business.id);
    expect(forBusiness?.customerEmail).toBe(s.customer1.email);
    const forCustomer = await getReservationFor(s.customer1, r!.id, "customer");
    expect(forCustomer?.customerEmail).toBeNull();
  });
});

describe("private messaging", () => {
  it("only participants can read or write a conversation", async () => {
    const s = await scenario();
    const convs = await listConversations(s.customer1, "customer");
    expect(convs).toHaveLength(1);
    const convId = convs[0]!.id;
    const conv = await getConversation(s.customer1, convId);
    expect(conv.messages.some((m) => m.body === "Bonjour, est-ce disponible ?")).toBe(true);

    // Knowing the identifier is not enough.
    expect(await errorCode(getConversation(s.customer2, convId))).toBe("not_found");
    expect(await errorCode(getConversation(s.ownerB, convId))).toBe("not_found");
    expect(await errorCode(sendMessage(s.customer2, convId, "spam"))).toBe("not_found");
    expect(await listConversations(s.ownerB, "business", s.ctxB.business.id)).toHaveLength(0);

    // The business participant can reply.
    await sendMessage(s.ownerA, convId, "Oui, disponible.");
    expect((await getConversation(s.customer1, convId)).messages.at(-1)?.body).toBe("Oui, disponible.");
  });

  it("row-level security denies access by default and to non-participants", async () => {
    const s = await scenario();
    // No RLS context at all → private rows are invisible to the application role.
    const noCtx = await db.select({ n: sql<number>`count(*)::int` }).from(messages);
    expect(noCtx[0]!.n).toBe(0);
    const asOther = await withRls({ userId: s.customer2.id, context: "user" }, (tx) => tx.select().from(conversations));
    expect(asOther).toHaveLength(0);
    const asParticipant = await withRls({ userId: s.customer1.id, context: "user" }, (tx) => tx.select().from(messages));
    expect(asParticipant.length).toBeGreaterThan(0);
    // A non-participant cannot insert a message even with a forged conversation id.
    const convId = asParticipant[0]!.conversationId;
    await expect(
      withRls({ userId: s.customer2.id, context: "user" }, (tx) => tx.insert(messages).values({ conversationId: convId, senderId: s.customer2.id, body: "x" })),
    ).rejects.toThrow();
    // Sender spoofing is refused too.
    await expect(
      withRls({ userId: s.customer1.id, context: "user" }, (tx) => tx.insert(messages).values({ conversationId: convId, senderId: s.ownerA.id, body: "x" })),
    ).rejects.toThrow();
    // Notifications are private to their recipient.
    const otherNotifs = await withRls({ userId: s.customer2.id, context: "user" }, (tx) => tx.select().from(notifications).where(eq(notifications.userId, s.ownerA.id)));
    expect(otherNotifs).toHaveLength(0);
    // Moderation context without an open report gives nothing, even for an admin.
    const admin = await createUser({ role: "admin", twoFactorEnabled: true });
    const mod = await withRls({ userId: admin.id, context: "moderation" }, (tx) => tx.select().from(messages));
    expect(mod).toHaveLength(0);
  });

  it("a participant can report a conversation; outsiders cannot", async () => {
    const s = await scenario();
    const [conv] = await listConversations(s.customer1, "customer");
    expect(await errorCode(createReport(s.customer2, { targetType: "conversation", targetId: conv!.id, reason: "spam", details: null }))).toBe("not_found");
    await createReport(s.customer1, { targetType: "conversation", targetId: conv!.id, reason: "harassment", details: null });
    expect(await errorCode(createReport(s.customer1, { targetType: "conversation", targetId: conv!.id, reason: "spam", details: null }))).toBe("already_reported");
  });
});

describe("reviews integrity", () => {
  it("only the customer of a completed rental can review, once", async () => {
    const s = await scenario();
    await respondToRequest(s.ctxA, s.requestId, "accept", null);
    const [r] = await db.select().from(reservations).where(eq(reservations.requestId, s.requestId));
    expect(await errorCode(createReview(s.customer1, r!.id, 5, "Parfait"))).toBe("not_eligible");
    await businessReservationAction(s.ctxA, r!.id, "handover", null);
    await businessReservationAction(s.ctxA, r!.id, "return", null);
    expect(await errorCode(createReview(s.customer2, r!.id, 1, "Fake"))).toBe("not_found");
    expect(await errorCode(createReview(s.ownerA, r!.id, 5, "Self review"))).toBe("not_found");
    await createReview(s.customer1, r!.id, 4, "Très bon matériel");
    expect(await errorCode(createReview(s.customer1, r!.id, 5, "Again"))).toBe("already_reviewed");
  });
});

describe("administration & audit", () => {
  it("suspension revokes sessions; admins cannot be suspended through the app", async () => {
    const admin = await createUser({ role: "admin", twoFactorEnabled: true });
    const otherAdmin = await createUser({ role: "admin", twoFactorEnabled: true });
    const user = await createUser();
    await db.insert(sessions).values({ id: `s_${user.id}`, token: `t_${user.id}`, userId: user.id, expiresAt: days(10) });
    await adminSetUserSuspended(admin, user.id, true, "Fraude");
    const [u] = await db.select().from(users).where(eq(users.id, user.id));
    expect(u!.banned).toBe(true);
    expect(await db.select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(0);
    expect(await errorCode(adminSetUserSuspended(admin, otherAdmin.id, true, "x"))).toBe("forbidden");
    expect(await errorCode(adminSetUserSuspended(admin, admin.id, true, "x"))).toBe("forbidden");
  });

  it("audit logs are append-only for the application role", async () => {
    const [log] = await db.select().from(auditLogs).limit(1);
    expect(log).toBeDefined();
    await expect(db.update(auditLogs).set({ action: "tampered" }).where(eq(auditLogs.id, log!.id))).rejects.toThrow();
    await expect(db.delete(auditLogs).where(eq(auditLogs.id, log!.id))).rejects.toThrow();
  });
});

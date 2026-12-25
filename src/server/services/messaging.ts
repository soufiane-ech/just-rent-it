import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { businessCapabilities } from "@/domain/permissions";
import type { BusinessStatus } from "@/domain/state-machines";
import { audit } from "../audit";
import type { Viewer } from "../auth/session";
import { type Tx, withRls } from "../db";
import {
  businesses,
  businessMembers,
  conversationParticipants,
  conversations,
  messages,
  products,
  rentalRequests,
  reports,
  users,
} from "../db/schema";
import { AppError } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { kickEmailOutbox, notify } from "./notifications";

const MAX_LINKS_PER_MESSAGE = 3;

/** Simple, explainable anti-spam rules (complemented by rate limits and user reports). */
export function looksLikeSpam(body: string): boolean {
  const links = body.match(/https?:\/\/|www\./gi)?.length ?? 0;
  if (links > MAX_LINKS_PER_MESSAGE) return true;
  if (/(.)\1{30,}/.test(body)) return true; // long runs of the same character
  return false;
}

/** System messages are stored as codes and rendered with localised templates. */
export function systemMessageBody(code: string, reference?: string) {
  return reference ? `${code}|${reference}` : code;
}

/**
 * Finds or creates the conversation between a customer and a business (optionally tied to a
 * rental request). MUST run inside a transaction with RLS settings applied.
 */
export async function ensureConversation(
  tx: Tx,
  input: { businessId: string; customerId: string; productId?: string | null; requestId?: string | null },
) {
  await tx
    .insert(conversations)
    .values({
      businessId: input.businessId,
      customerId: input.customerId,
      productId: input.productId ?? null,
      requestId: input.requestId ?? null,
    })
    .onConflictDoNothing();
  const [conv] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.businessId, input.businessId),
        eq(conversations.customerId, input.customerId),
        input.requestId ? eq(conversations.requestId, input.requestId) : sql`${conversations.requestId} IS NULL`,
      ),
    )
    .limit(1);
  if (!conv) throw new AppError("forbidden");
  const members = await tx
    .select({ userId: businessMembers.userId })
    .from(businessMembers)
    .where(eq(businessMembers.businessId, input.businessId));
  await tx
    .insert(conversationParticipants)
    .values([
      { conversationId: conv.id, userId: input.customerId, side: "customer" as const },
      ...members.map((m) => ({ conversationId: conv.id, userId: m.userId, side: "business" as const })),
    ])
    .onConflictDoNothing();
  return conv.id;
}

export async function postSystemMessage(tx: Tx, conversationId: string, senderId: string, code: string, reference?: string) {
  await tx.insert(messages).values({ conversationId, senderId, kind: "system", body: systemMessageBody(code, reference) });
  await tx.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
}

type ConversationAccess = {
  conversation: typeof conversations.$inferSelect;
  side: "customer" | "business";
  businessStatus: BusinessStatus;
};

/** Explicit participant check (in addition to RLS): an identifier alone never grants access. */
async function accessConversation(tx: Tx, viewer: Viewer, conversationId: string): Promise<ConversationAccess> {
  const [row] = await tx
    .select({ conversation: conversations, businessStatus: businesses.status })
    .from(conversations)
    .innerJoin(businesses, eq(businesses.id, conversations.businessId))
    .where(eq(conversations.id, conversationId))
    .limit(1);
  if (!row) throw new AppError("not_found");
  if (row.conversation.customerId === viewer.id) {
    return { conversation: row.conversation, side: "customer", businessStatus: row.businessStatus as BusinessStatus };
  }
  const [member] = await tx
    .select({ userId: businessMembers.userId })
    .from(businessMembers)
    .where(and(eq(businessMembers.businessId, row.conversation.businessId), eq(businessMembers.userId, viewer.id)));
  if (!member) throw new AppError("not_found");
  return { conversation: row.conversation, side: "business", businessStatus: row.businessStatus as BusinessStatus };
}

export async function sendMessage(viewer: Viewer, conversationId: string, body: string) {
  await enforceRateLimit("sendMessage", viewer.id);
  await enforceRateLimit("sendMessageHourly", viewer.id);
  if (looksLikeSpam(body)) throw new AppError("validation", { body: "spam" });
  await withRls({ userId: viewer.id, context: "user" }, async (tx) => {
    const access = await accessConversation(tx, viewer, conversationId);
    if (access.side === "business" && !businessCapabilities(access.businessStatus).message) throw new AppError("business_suspended");
    if (access.side === "customer" && !["approved", "suspended"].includes(access.businessStatus)) throw new AppError("forbidden");
    if (!access.conversation.customerId) throw new AppError("forbidden"); // counterpart deleted their account
    const now = new Date();
    await tx.insert(messages).values({ conversationId, senderId: viewer.id, kind: "user", body });
    await tx.update(conversations).set({ lastMessageAt: now }).where(eq(conversations.id, conversationId));
    await tx
      .update(conversationParticipants)
      .set({ lastReadAt: now })
      .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, viewer.id)));

    const others = await tx
      .select({ userId: conversationParticipants.userId, side: conversationParticipants.side })
      .from(conversationParticipants)
      .where(and(eq(conversationParticipants.conversationId, conversationId), ne(conversationParticipants.userId, viewer.id)));
    const hourBucket = Math.floor(now.getTime() / 3_600_000);
    for (const side of ["customer", "business"] as const) {
      const recipients = others.filter((o) => o.side === side).map((o) => o.userId);
      if (!recipients.length) continue;
      await notify(tx, {
        userIds: recipients,
        type: "message_new",
        href: side === "business" ? `/pro/messages/${conversationId}` : `/account/messages/${conversationId}`,
        payload: {},
        dedupeKey: `msg:${conversationId}:${hourBucket}`,
        email: "newMessage",
      });
    }

    // A customer answering an information request puts the request back in the business's queue.
    if (access.side === "customer" && access.conversation.requestId) {
      const updated = await tx
        .update(rentalRequests)
        .set({ status: "pending", updatedAt: now })
        .where(and(eq(rentalRequests.id, access.conversation.requestId), eq(rentalRequests.status, "info_requested")))
        .returning({ id: rentalRequests.id, reference: rentalRequests.reference, businessId: rentalRequests.businessId });
      if (updated[0]) {
        const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, updated[0].businessId));
        await notify(tx, {
          userIds: members.map((m) => m.userId),
          type: "request_customer_replied",
          href: `/pro/requests/${updated[0].id}`,
          payload: { reference: updated[0].reference },
          dedupeKey: `req-replied:${updated[0].id}:${hourBucket}`,
        });
      }
    }
  });
  kickEmailOutbox();
}

/** A customer contacts a business (general inquiry, optionally about a product). */
export async function startConversation(viewer: Viewer, businessId: string, productId: string | undefined, body: string) {
  await enforceRateLimit("newConversation", viewer.id);
  const conversationId = await withRls({ userId: viewer.id, context: "user" }, async (tx) => {
    const [b] = await tx.select({ status: businesses.status }).from(businesses).where(eq(businesses.id, businessId));
    if (!b || b.status !== "approved") throw new AppError("not_found");
    const [own] = await tx
      .select({ userId: businessMembers.userId })
      .from(businessMembers)
      .where(and(eq(businessMembers.businessId, businessId), eq(businessMembers.userId, viewer.id)));
    if (own) throw new AppError("own_product");
    let validProduct: string | null = null;
    if (productId) {
      const [p] = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.businessId, businessId)));
      validProduct = p?.id ?? null;
    }
    return ensureConversation(tx, { businessId, customerId: viewer.id, productId: validProduct });
  });
  await sendMessage(viewer, conversationId, body);
  return conversationId;
}

export type ConversationSummary = {
  id: string;
  counterpartName: string;
  productTitle: string | null;
  requestReference: string | null;
  lastMessageAt: Date;
  lastMessage: string | null;
  lastMessageKind: "user" | "system" | null;
  unread: number;
};

export async function listConversations(viewer: Viewer, side: "customer" | "business", businessId?: string) {
  return withRls({ userId: viewer.id, context: "user" }, async (tx): Promise<ConversationSummary[]> => {
    const rows = await tx
      .select({
        id: conversations.id,
        businessName: businesses.name,
        customerName: users.name,
        productTitle: products.title,
        requestReference: rentalRequests.reference,
        lastMessageAt: conversations.lastMessageAt,
        lastReadAt: conversationParticipants.lastReadAt,
      })
      .from(conversations)
      .innerJoin(businesses, eq(businesses.id, conversations.businessId))
      .leftJoin(users, eq(users.id, conversations.customerId))
      .leftJoin(products, eq(products.id, conversations.productId))
      .leftJoin(rentalRequests, eq(rentalRequests.id, conversations.requestId))
      .innerJoin(
        conversationParticipants,
        and(eq(conversationParticipants.conversationId, conversations.id), eq(conversationParticipants.userId, viewer.id)),
      )
      .where(side === "customer" ? eq(conversations.customerId, viewer.id) : eq(conversations.businessId, businessId!))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(100);
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [lasts, unread] = await Promise.all([
      tx.execute<{ conversation_id: string; body: string; kind: "user" | "system"; hidden: boolean }>(sql`
        SELECT DISTINCT ON (conversation_id) conversation_id, body, kind, hidden_by_moderation AS hidden
          FROM messages WHERE conversation_id IN ${ids}
         ORDER BY conversation_id, created_at DESC`),
      tx.execute<{ conversation_id: string; n: number }>(sql`
        SELECT m.conversation_id, count(*)::int AS n
          FROM messages m
          JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id AND cp.user_id = ${viewer.id}
         WHERE m.conversation_id IN ${ids}
           AND (m.sender_id IS DISTINCT FROM ${viewer.id})
           AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)
         GROUP BY m.conversation_id`),
    ]);
    const lastBy = new Map(lasts.map((l) => [l.conversation_id, l]));
    const unreadBy = new Map(unread.map((u) => [u.conversation_id, Number(u.n)]));
    return rows.map((r) => {
      const last = lastBy.get(r.id);
      return {
        id: r.id,
        counterpartName: side === "customer" ? r.businessName : (r.customerName ?? ""),
        productTitle: r.productTitle,
        requestReference: r.requestReference,
        lastMessageAt: r.lastMessageAt,
        lastMessage: last ? (last.hidden ? null : last.body.slice(0, 140)) : null,
        lastMessageKind: last?.kind ?? null,
        unread: unreadBy.get(r.id) ?? 0,
      };
    });
  });
}

export async function getConversation(viewer: Viewer, conversationId: string) {
  return withRls({ userId: viewer.id, context: "user" }, async (tx) => {
    const access = await accessConversation(tx, viewer, conversationId);
    const [meta] = await tx
      .select({
        businessName: businesses.name,
        businessSlug: businesses.slug,
        customerName: users.name,
        productTitle: products.title,
        productSlug: products.slug,
        requestId: rentalRequests.id,
        requestReference: rentalRequests.reference,
      })
      .from(conversations)
      .innerJoin(businesses, eq(businesses.id, conversations.businessId))
      .leftJoin(users, eq(users.id, conversations.customerId))
      .leftJoin(products, eq(products.id, conversations.productId))
      .leftJoin(rentalRequests, eq(rentalRequests.id, conversations.requestId))
      .where(eq(conversations.id, conversationId));
    const list = await tx
      .select({
        id: messages.id,
        senderId: messages.senderId,
        kind: messages.kind,
        body: messages.body,
        hidden: messages.hiddenByModeration,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(300);
    await tx
      .update(conversationParticipants)
      .set({ lastReadAt: new Date() })
      .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, viewer.id)));
    return {
      id: conversationId,
      side: access.side,
      canReply: Boolean(access.conversation.customerId) && ["approved", "suspended"].includes(access.businessStatus),
      meta: meta!,
      messages: list.reverse().map((m) => ({ ...m, body: m.hidden ? "" : m.body, mine: m.senderId === viewer.id })),
    };
  });
}

export async function countUnreadConversations(viewer: Viewer) {
  return withRls({ userId: viewer.id, context: "user" }, async (tx) => {
    const rows = await tx.execute<{ n: number }>(sql`
      SELECT count(DISTINCT m.conversation_id)::int AS n
        FROM conversation_participants cp
        JOIN messages m ON m.conversation_id = cp.conversation_id
       WHERE cp.user_id = ${viewer.id}
         AND m.sender_id IS DISTINCT FROM ${viewer.id}
         AND (cp.last_read_at IS NULL OR m.created_at > cp.last_read_at)`);
    return Number(rows[0]?.n ?? 0);
  });
}

// --- Exceptional moderation access (admin, reported conversations only, audited) ------

export async function moderationGetConversation(admin: Viewer, conversationId: string, reportId: string) {
  return withRls({ userId: admin.id, context: "moderation" }, async (tx) => {
    const [report] = await tx
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.id, reportId),
          eq(reports.targetType, "conversation"),
          eq(reports.targetId, conversationId),
          inArray(reports.status, ["open", "in_review"]),
        ),
      );
    if (!report) throw new AppError("forbidden");
    await audit(
      { actorId: admin.id, actorRole: "admin", action: "conversation.moderation_access", targetType: "conversation", targetId: conversationId, reason: `report:${reportId}` },
      tx,
    );
    const list = await tx
      .select({ id: messages.id, senderId: messages.senderId, senderName: users.name, kind: messages.kind, body: messages.body, hidden: messages.hiddenByModeration, createdAt: messages.createdAt })
      .from(messages)
      .leftJoin(users, eq(users.id, messages.senderId))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt))
      .limit(500);
    return list;
  });
}

export async function moderationHideMessage(admin: Viewer, conversationId: string, messageId: string, hidden: boolean) {
  await withRls({ userId: admin.id, context: "moderation" }, async (tx) => {
    const res = await tx
      .update(messages)
      .set({ hiddenByModeration: hidden })
      .where(and(eq(messages.id, messageId), eq(messages.conversationId, conversationId)))
      .returning({ id: messages.id });
    if (res.length === 0) throw new AppError("forbidden");
    await audit(
      { actorId: admin.id, actorRole: "admin", action: hidden ? "message.hide" : "message.unhide", targetType: "message", targetId: messageId },
      tx,
    );
  });
}

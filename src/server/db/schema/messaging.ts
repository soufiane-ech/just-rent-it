/**
 * Private customer <-> business messaging. Access is granted ONLY through
 * `conversation_participants` (enforced in the service layer AND by row-level security).
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { businesses } from "./business";
import { messageKind, participantSide } from "./enums";
import { products } from "./products";
import { rentalRequests } from "./rentals";

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    customerId: text("customer_id").references(() => users.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    requestId: uuid("request_id").references(() => rentalRequests.id, { onDelete: "set null" }),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // One general thread per (business, customer) and one thread per request.
    unique("conversations_pair_request_uq").on(t.businessId, t.customerId, t.requestId).nullsNotDistinct(),
    index("conversations_last_message_idx").on(t.lastMessageAt),
  ],
);

export const conversationParticipants = pgTable(
  "conversation_participants",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    side: participantSide("side").notNull(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.conversationId, t.userId] }),
    index("conversation_participants_user_idx").on(t.userId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: text("sender_id").references(() => users.id, { onDelete: "set null" }),
    kind: messageKind("kind").notNull().default("user"),
    body: text("body").notNull(),
    hiddenByModeration: boolean("hidden_by_moderation").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("messages_body_length", sql`char_length(${t.body}) BETWEEN 1 AND 4000`),
    index("messages_conversation_created_idx").on(t.conversationId, t.createdAt),
    index("messages_sender_created_idx").on(t.senderId, t.createdAt),
  ],
);

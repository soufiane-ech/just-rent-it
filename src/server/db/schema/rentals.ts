/**
 * Rental requests, quotes and reservations are DISTINCT concepts (see docs/DATABASE.md):
 *  - a request is a customer's ask, never a commitment;
 *  - a quote is the business's priced offer;
 *  - a reservation is a confirmed allocation of stock.
 * Snapshots (title, prices) preserve history even if a product is later edited or archived.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { businesses } from "./business";
import {
  fulfillmentPreference,
  quoteItemKind,
  quoteStatus,
  requestStatus,
  requestType,
  reservationStatus,
  reviewStatus,
} from "./enums";
import { products } from "./products";

export type PriceSnapshot = { unit: "hour" | "day" | "week"; amountCents: number }[];

export const rentalRequests = pgTable(
  "rental_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    customerId: text("customer_id").references(() => users.id, { onDelete: "set null" }),
    type: requestType("type").notNull(),
    status: requestStatus("status").notNull().default("pending"),
    quantity: integer("quantity").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    fulfillment: fulfillmentPreference("fulfillment"),
    message: text("message"),
    productTitleSnapshot: text("product_title_snapshot").notNull(),
    priceSnapshot: jsonb("price_snapshot").$type<PriceSnapshot>().notNull().default([]),
    /** Server-calculated estimate at submission time; null for quote-only products. */
    estimatedTotalCents: bigint("estimated_total_cents", { mode: "number" }),
    businessNote: text("business_note"),
    idempotencyKey: text("idempotency_key").notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("rental_requests_interval", sql`${t.endsAt} > ${t.startsAt}`),
    check("rental_requests_quantity", sql`${t.quantity} >= 1 AND ${t.quantity} <= 100000`),
    uniqueIndex("rental_requests_idempotency_uq").on(t.customerId, t.idempotencyKey),
    index("rental_requests_business_status_idx").on(t.businessId, t.status, t.createdAt),
    index("rental_requests_customer_idx").on(t.customerId, t.createdAt),
    index("rental_requests_expiry_idx").on(t.status, t.expiresAt),
  ],
);

export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => rentalRequests.id, { onDelete: "restrict" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    customerId: text("customer_id").references(() => users.id, { onDelete: "set null" }),
    status: quoteStatus("status").notNull().default("sent"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    totalCents: bigint("total_cents", { mode: "number" }).notNull(),
    conditions: text("conditions"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("quotes_interval", sql`${t.endsAt} > ${t.startsAt}`),
    check("quotes_total", sql`${t.totalCents} >= 0`),
    check("quotes_expiry", sql`${t.expiresAt} > ${t.createdAt}`),
    // At most one outstanding quote per request.
    uniqueIndex("quotes_one_open_per_request_uq").on(t.requestId).where(sql`${t.status} = 'sent'`),
    index("quotes_customer_idx").on(t.customerId, t.createdAt),
    index("quotes_expiry_idx").on(t.status, t.expiresAt),
  ],
);

export const quoteItems = pgTable(
  "quote_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quoteId: uuid("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    kind: quoteItemKind("kind").notNull(),
    productId: uuid("product_id").references(() => products.id, { onDelete: "restrict" }),
    label: text("label").notNull(),
    quantity: integer("quantity").notNull().default(1),
    /** Line total in centimes (quantity already applied). */
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    check("quote_items_quantity", sql`${t.quantity} >= 1`),
    check("quote_items_amount", sql`${t.amountCents} >= 0`),
    check(
      "quote_items_product_kind",
      sql`(${t.kind} = 'product' AND ${t.productId} IS NOT NULL) OR (${t.kind} = 'fee' AND ${t.productId} IS NULL)`,
    ),
    index("quote_items_quote_idx").on(t.quoteId),
  ],
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull().unique(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    customerId: text("customer_id").references(() => users.id, { onDelete: "set null" }),
    requestId: uuid("request_id").references(() => rentalRequests.id, { onDelete: "restrict" }),
    quoteId: uuid("quote_id").references(() => quotes.id, { onDelete: "restrict" }),
    status: reservationStatus("status").notNull().default("confirmed"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** Agreed amount (from the quote or the server estimate). Payment happens outside the platform. */
    totalCents: bigint("total_cents", { mode: "number" }),
    fulfillment: fulfillmentPreference("fulfillment"),
    handedOverAt: timestamp("handed_over_at", { withTimezone: true }),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: text("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    cancellationReason: text("cancellation_reason"),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reservations_interval", sql`${t.endsAt} > ${t.startsAt}`),
    uniqueIndex("reservations_request_uq").on(t.requestId),
    index("reservations_business_status_idx").on(t.businessId, t.status, t.startsAt),
    index("reservations_customer_idx").on(t.customerId, t.startsAt),
  ],
);

/**
 * Stock allocations. `allocatesStock` is true while the reservation holds units
 * (confirmed / in_progress) and is enforced by the `enforce_product_capacity` trigger.
 */
export const reservationItems = pgTable(
  "reservation_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    allocatesStock: boolean("allocates_stock").notNull().default(true),
    productTitleSnapshot: text("product_title_snapshot").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }),
  },
  (t) => [
    check("reservation_items_interval", sql`${t.endsAt} > ${t.startsAt}`),
    check("reservation_items_quantity", sql`${t.quantity} >= 1`),
    index("reservation_items_product_period_idx")
      .using("gist", t.productId, sql`tstzrange(${t.startsAt}, ${t.endsAt}, '[)')`)
      .where(sql`${t.allocatesStock}`),
    index("reservation_items_reservation_idx").on(t.reservationId),
  ],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservationId: uuid("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "restrict" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    customerId: text("customer_id").references(() => users.id, { onDelete: "set null" }),
    rating: smallint("rating").notNull(),
    body: text("body"),
    status: reviewStatus("status").notNull().default("published"),
    moderationNote: text("moderation_note"),
    businessResponse: text("business_response"),
    businessRespondedAt: timestamp("business_responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reviews_rating", sql`${t.rating} BETWEEN 1 AND 5`),
    // One review per eligible rental.
    uniqueIndex("reviews_reservation_uq").on(t.reservationId),
    index("reviews_business_status_idx").on(t.businessId, t.status, t.createdAt),
    index("reviews_product_status_idx").on(t.productId, t.status),
  ],
);

/** Rental products, pricing, images and availability blocks. */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { businesses } from "./business";
import { categories, cities } from "./catalog";
import { availabilityBlockKind, priceUnit, pricingMode, productCondition, productStatus } from "./enums";

export type ProductAttributeValues = Record<string, string | number | boolean>;

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "restrict" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    condition: productCondition("condition"),
    status: productStatus("status").notNull().default("draft"),
    moderationNote: text("moderation_note"),
    pricingMode: pricingMode("pricing_mode").notNull().default("priced"),
    /** Total units owned and rentable. */
    totalQuantity: integer("total_quantity").notNull().default(1),
    /** Units currently out of service (damaged / lost) — excluded from every interval. */
    unavailableQuantity: integer("unavailable_quantity").notNull().default(0),
    minRentalHours: integer("min_rental_hours"),
    depositAmountCents: bigint("deposit_amount_cents", { mode: "number" }),
    rentalConditions: text("rental_conditions"),
    pickupAvailable: boolean("pickup_available").notNull().default(true),
    deliveryAvailable: boolean("delivery_available").notNull().default(false),
    deliveryInfo: text("delivery_info"),
    attributes: jsonb("attributes").$type<ProductAttributeValues>().notNull().default({}),
    /** Accent/diacritic-normalised text used for multilingual search (see lib/normalize.ts). */
    searchText: text("search_text").notNull().default(""),
    /** Denormalised "from" price shown on cards and used for sorting. Null for quote-only. */
    displayPriceCents: bigint("display_price_cents", { mode: "number" }),
    displayPriceUnit: priceUnit("display_price_unit"),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
    ratingCount: integer("rating_count").notNull().default(0),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("products_total_quantity", sql`${t.totalQuantity} >= 1 AND ${t.totalQuantity} <= 100000`),
    check(
      "products_unavailable_quantity",
      sql`${t.unavailableQuantity} >= 0 AND ${t.unavailableQuantity} <= ${t.totalQuantity}`,
    ),
    check("products_min_rental_hours", sql`${t.minRentalHours} IS NULL OR ${t.minRentalHours} BETWEEN 1 AND 8760`),
    check("products_deposit", sql`${t.depositAmountCents} IS NULL OR ${t.depositAmountCents} >= 0`),
    check("products_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    index("products_business_status_idx").on(t.businessId, t.status),
    index("products_public_idx").on(t.status, t.categoryId, t.cityId),
    index("products_published_at_idx").on(t.publishedAt),
    index("products_search_trgm_idx").using("gin", sql`${t.searchText} gin_trgm_ops`),
    index("products_attributes_gin_idx").using("gin", t.attributes),
  ],
);

/** One price per pricing unit. Amounts are integer centimes of MAD (never floating point). */
export const productPrices = pgTable(
  "product_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    unit: priceUnit("unit").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  },
  (t) => [
    uniqueIndex("product_prices_product_unit_uq").on(t.productId, t.unit),
    check("product_prices_amount", sql`${t.amountCents} > 0 AND ${t.amountCents} <= 100000000000`),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Base key in PUBLIC storage; variants are `${key}-{width}.webp`. */
    storageKey: text("storage_key").notNull().unique(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    altText: text("alt_text"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("product_images_product_sort_idx").on(t.productId, t.sortOrder)],
);

/**
 * Periods during which units are not rentable on the platform: external reservations taken
 * outside Just Rent It, maintenance, or manual blocks. Intervals are half-open [startsAt, endsAt).
 * The private `note` is visible to the owning business only.
 */
export const availabilityBlocks = pgTable(
  "availability_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    kind: availabilityBlockKind("kind").notNull(),
    quantity: integer("quantity").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    note: text("note"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("availability_blocks_interval", sql`${t.endsAt} > ${t.startsAt}`),
    check("availability_blocks_quantity", sql`${t.quantity} >= 1`),
    index("availability_blocks_product_period_idx").using(
      "gist",
      t.productId,
      sql`tstzrange(${t.startsAt}, ${t.endsAt}, '[)')`,
    ),
    index("availability_blocks_business_idx").on(t.businessId, t.startsAt),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] }), index("favorites_product_idx").on(t.productId)],
);

/** Rental businesses (tenants), memberships, verification workflow and private documents. */
import { sql } from "drizzle-orm";
import {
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
import { categories, cities } from "./catalog";
import { businessMemberRole, businessStatus } from "./enums";

export type OpeningHours = Partial<
  Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", { open: string; close: string } | null>
>;

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    status: businessStatus("status").notNull().default("draft"),
    cityId: uuid("city_id").references(() => cities.id, { onDelete: "restrict" }),
    // ----- public contact & storefront (shown only once approved) -----
    address: text("address"),
    serviceArea: text("service_area"),
    publicPhone: text("public_phone"),
    whatsappPhone: text("whatsapp_phone"),
    publicEmail: text("public_email"),
    website: text("website"),
    logoKey: text("logo_key"),
    coverKey: text("cover_key"),
    openingHours: jsonb("opening_hours").$type<OpeningHours>(),
    rentalConditions: text("rental_conditions"),
    // ----- private verification information (never exposed publicly) -----
    contactPersonName: text("contact_person_name"),
    professionalEmail: text("professional_email"),
    professionalPhone: text("professional_phone"),
    /** ICE / RC number when applicable. Optional, admin-only. */
    registrationNumber: text("registration_number"),
    // ----- lifecycle -----
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    /** Set when an administrator verified the business registration (stronger "verified" badge). */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    // ----- cached aggregates (maintained transactionally by the review service) -----
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }),
    ratingCount: integer("rating_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("businesses_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check("businesses_rating_count_nonneg", sql`${t.ratingCount} >= 0`),
    index("businesses_status_idx").on(t.status),
    index("businesses_city_idx").on(t.cityId),
  ],
);

export const businessMembers = pgTable(
  "business_members",
  {
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: businessMemberRole("role").notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId, t.userId] }),
    // V1: a user belongs to at most one business.
    uniqueIndex("business_members_user_uq").on(t.userId),
  ],
);

export const businessCategories = pgTable(
  "business_categories",
  {
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.categoryId] })],
);

/** Immutable verification history (status changes with reviewer notes). */
export const businessStatusEvents = pgTable(
  "business_status_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    fromStatus: businessStatus("from_status"),
    toStatus: businessStatus("to_status").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("business_status_events_business_idx").on(t.businessId, t.createdAt)],
);

/**
 * Optional private verification documents. Stored in the PRIVATE storage area, accessible only
 * to administrators through short-lived signed URLs. `deleteAfter` drives the retention job.
 */
export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull().unique(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: text("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    deleteAfter: timestamp("delete_after", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("verification_documents_size", sql`${t.sizeBytes} > 0 AND ${t.sizeBytes} <= 10485760`),
    index("verification_documents_business_idx").on(t.businessId),
  ],
);

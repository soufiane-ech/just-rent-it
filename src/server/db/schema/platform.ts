/** Cross-cutting platform tables: reports, notifications, preferences, subscriptions, analytics, audit, rate limits. */
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { businesses } from "./business";
import {
  analyticsEventType,
  billingInterval,
  reportReason,
  reportStatus,
  reportTargetType,
  subscriptionStatus,
} from "./enums";
import { products } from "./products";

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: text("reporter_id").references(() => users.id, { onDelete: "set null" }),
    targetType: reportTargetType("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: reportReason("reason").notNull(),
    details: text("details"),
    status: reportStatus("status").notNull().default("open"),
    moderatorId: text("moderator_id").references(() => users.id, { onDelete: "set null" }),
    moderatorNote: text("moderator_note"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // A reporter can have only one open report per target (anti-spam).
    uniqueIndex("reports_open_per_reporter_target_uq")
      .on(t.reporterId, t.targetType, t.targetId)
      .where(sql`${t.status} IN ('open', 'in_review')`),
    index("reports_status_created_idx").on(t.status, t.createdAt),
    index("reports_target_idx").on(t.targetType, t.targetId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    /** Identifiers & references only — never message contents or private data of third parties. */
    payload: jsonb("payload").$type<Record<string, string | number | null>>().notNull().default({}),
    href: text("href"),
    dedupeKey: text("dedupe_key"),
    readAt: timestamp("read_at", { withTimezone: true }),
    /** Email outbox: template to send (null = in-app only), processed after commit and by cron. */
    emailTemplate: text("email_template"),
    emailAttempts: integer("email_attempts").notNull().default(0),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_email_outbox_idx")
      .on(t.createdAt)
      .where(sql`${t.emailTemplate} IS NOT NULL AND ${t.emailedAt} IS NULL`),
  ],
);

export const userPreferences = pgTable("user_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  emailRequests: boolean("email_requests").notNull().default(true),
  emailMessages: boolean("email_messages").notNull().default(true),
  emailReservations: boolean("email_reservations").notNull().default(true),
  emailReviews: boolean("email_reviews").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlanFeatures = {
  maxPublishedProducts?: number | null;
  maxImagesPerProduct?: number | null;
  featuredPlacement?: boolean;
  analyticsHistoryDays?: number | null;
};

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    nameFr: text("name_fr").notNull(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull(),
    /** Future price — NEVER displayed or charged while FEATURE_MONETIZATION is false. */
    priceCents: bigint("price_cents", { mode: "number" }),
    billingInterval: billingInterval("billing_interval"),
    trialDays: integer("trial_days").notNull().default(0),
    features: jsonb("features").$type<PlanFeatures>().notNull().default({}),
    isDefault: boolean("is_default").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("subscription_plans_price", sql`${t.priceCents} IS NULL OR ${t.priceCents} >= 0`),
    check("subscription_plans_trial", sql`${t.trialDays} BETWEEN 0 AND 365`),
    uniqueIndex("subscription_plans_one_default_uq").on(t.isDefault).where(sql`${t.isDefault}`),
  ],
);

export const businessSubscriptions = pgTable(
  "business_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .unique()
      .references(() => businesses.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "restrict" }),
    status: subscriptionStatus("status").notNull().default("complimentary"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    /** Reserved for a future billing provider integration. */
    provider: text("provider"),
    providerReference: text("provider_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("business_subscriptions_plan_idx").on(t.planId)],
);

/**
 * Privacy-conscious analytics: no IP address, no user agent. `visitorHash` is a salted daily hash
 * of a random first-party cookie, used only to de-duplicate views. Retention: 13 months.
 */
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    type: analyticsEventType("type").notNull(),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    visitorHash: text("visitor_hash"),
    metadata: jsonb("metadata").$type<Record<string, string | number | null>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("analytics_events_business_type_created_idx").on(t.businessId, t.type, t.createdAt),
    index("analytics_events_type_created_idx").on(t.type, t.createdAt),
    // The daily de-duplication unique index (NULLS NOT DISTINCT + partial) lives in drizzle/0001_custom.sql.
  ],
);

/**
 * Append-only audit trail of sensitive actions. UPDATE/DELETE are rejected by a trigger and
 * revoked from the application role (see migrations). Never store secrets or message contents.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: text("actor_id"),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    changes: jsonb("changes").$type<Record<string, unknown>>(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_target_idx").on(t.targetType, t.targetId),
    index("audit_logs_actor_idx").on(t.actorId, t.createdAt),
  ],
);

/** Fixed-window rate limiting shared by all app instances (no Redis needed at this scale). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
});

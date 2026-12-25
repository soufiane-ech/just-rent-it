import { pgEnum } from "drizzle-orm/pg-core";

export const businessStatus = pgEnum("business_status", [
  "draft",
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "suspended",
]);

export const businessMemberRole = pgEnum("business_member_role", ["owner", "manager"]);

export const attributeType = pgEnum("attribute_type", ["text", "number", "boolean", "select"]);

export const productStatus = pgEnum("product_status", [
  "draft",
  "pending_review",
  "published",
  "rejected",
  "unpublished",
  "archived",
]);

export const productCondition = pgEnum("product_condition", ["new", "like_new", "good", "fair"]);

export const pricingMode = pgEnum("pricing_mode", ["priced", "quote"]);

export const priceUnit = pgEnum("price_unit", ["hour", "day", "week"]);

export const availabilityBlockKind = pgEnum("availability_block_kind", [
  "external_reservation",
  "maintenance",
  "blocked",
]);

export const fulfillmentPreference = pgEnum("fulfillment_preference", ["pickup", "delivery", "either"]);

export const requestType = pgEnum("request_type", ["reservation", "quote"]);

export const requestStatus = pgEnum("request_status", [
  "pending",
  "info_requested",
  "quoted",
  "confirmed",
  "rejected",
  "cancelled",
  "expired",
]);

export const quoteStatus = pgEnum("quote_status", ["sent", "accepted", "declined", "expired", "withdrawn"]);

export const quoteItemKind = pgEnum("quote_item_kind", ["product", "fee"]);

export const reservationStatus = pgEnum("reservation_status", [
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
]);

export const reviewStatus = pgEnum("review_status", ["published", "hidden"]);

export const reportTargetType = pgEnum("report_target_type", [
  "product",
  "business",
  "review",
  "conversation",
  "user",
]);

export const reportReason = pgEnum("report_reason", [
  "fraud",
  "inappropriate",
  "spam",
  "misleading",
  "harassment",
  "safety",
  "other",
]);

export const reportStatus = pgEnum("report_status", ["open", "in_review", "resolved", "dismissed"]);

export const participantSide = pgEnum("participant_side", ["customer", "business"]);

export const messageKind = pgEnum("message_kind", ["user", "system"]);

export const subscriptionStatus = pgEnum("subscription_status", [
  "complimentary",
  "trialing",
  "active",
  "past_due",
  "cancelled",
  "expired",
]);

export const billingInterval = pgEnum("billing_interval", ["month", "year"]);

export const analyticsEventType = pgEnum("analytics_event_type", [
  "product_view",
  "business_view",
  "search",
  "favorite_add",
  "request_submitted",
  "quote_requested",
  "whatsapp_click",
  "phone_click",
  "reservation_confirmed",
]);

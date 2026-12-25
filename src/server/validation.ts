import "server-only";
import { z } from "zod";
import { parseMadToCents } from "@/domain/money";
import { zonedLocalToUtc } from "@/domain/time";

/**
 * Centralised server-side validation schemas. Frontend validation is only a UX aid; every
 * server action parses its input with one of these schemas. Error messages are i18n keys
 * (`validation.<key>`).
 */
const trimmed = (max: number) => z.string().trim().max(max, "too_long");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "too_long")
    .optional()
    .transform((v) => (v ? v : null));

/** Moroccan phone numbers → E.164 (+212XXXXXXXXX). Accepts 06…, 07…, 05…, 08…, +212…, 00212…. */
export function normalizeMoroccanPhone(raw: string): string | null {
  const digits = raw.replace(/[\s().-]/g, "");
  const m = /^(?:\+212|00212|0)([5-8]\d{8})$/.exec(digits);
  return m ? `+212${m[1]}` : null;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeMoroccanPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return n;
  });

export const optionalPhone = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const n = normalizeMoroccanPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return n;
  });

export const uuidSchema = z.uuid("invalid");

const localDateTime = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const d = zonedLocalToUtc(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "date" });
      return z.NEVER;
    }
    return d;
  });

const madAmount = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const c = parseMadToCents(v);
    if (c === null) {
      ctx.addIssue({ code: "custom", message: "amount" });
      return z.NEVER;
    }
    return c;
  });

const optionalMadAmount = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const c = parseMadToCents(v);
    if (c === null) {
      ctx.addIssue({ code: "custom", message: "amount" });
      return z.NEVER;
    }
    return c;
  });

const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

const intIn = (min: number, max: number) =>
  z.coerce.number({ error: "number" }).int("number").min(min, "min").max(max, "max");

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug")
  .max(60, "too_long");

// --- Account ---------------------------------------------------------------
export const profileSchema = z.object({
  name: trimmed(80).min(2, "required"),
  phone: optionalPhone,
  locale: z.enum(["fr", "ar", "en"]),
});

export const preferencesSchema = z.object({
  emailRequests: checkbox,
  emailMessages: checkbox,
  emailReservations: checkbox,
  emailReviews: checkbox,
});

// --- Authentication --------------------------------------------------------
const email = z.string().trim().toLowerCase().max(254, "too_long").pipe(z.email("email"));
const newPassword = z.string().min(10, "password_short").max(128, "too_long");
/** Only same-site relative paths are accepted as post-login destinations (no open redirects). */
export const safeNext = z
  .string()
  .optional()
  .transform((v) => (v && /^\/(?!\/)[^\\\s]*$/.test(v) && !v.includes("://") ? v.slice(0, 500) : null));

export const signInSchema = z.object({ email, password: z.string().min(1, "required").max(128, "too_long"), next: safeNext });
export const signUpSchema = z.object({
  name: trimmed(80).min(2, "required"),
  email,
  password: newPassword,
  accountType: z.enum(["customer", "professional"], { error: "required" }),
  acceptTerms: z.literal("on", { error: "accept_terms" }),
});
export const emailOnlySchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ token: z.string().min(10, "invalid").max(500), password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "password_mismatch", path: ["confirm"] });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "required").max(128), password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "password_mismatch", path: ["confirm"] });
export const passwordOnlySchema = z.object({ password: z.string().min(1, "required").max(128) });
export const totpCodeSchema = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/[\s-]+/g, ""))
    .pipe(z.string().min(6, "code").max(20, "code")),
  method: z.enum(["totp", "backup"]).default("totp"),
  trustDevice: checkbox,
  next: safeNext,
});

// --- Business --------------------------------------------------------------
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time");
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const businessProfileSchema = z.object({
  name: trimmed(80).min(2, "required"),
  description: optionalText(3000),
  cityId: uuidSchema,
  address: optionalText(200),
  serviceArea: optionalText(200),
  publicPhone: optionalPhone,
  whatsappPhone: optionalPhone,
  publicEmail: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null)
    .pipe(z.email("email").nullable()),
  website: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || null)
    .pipe(z.url({ protocol: /^https?$/, error: "url" }).nullable()),
  rentalConditions: optionalText(3000),
  contactPersonName: trimmed(80).min(2, "required"),
  professionalEmail: z.email("email").max(120),
  professionalPhone: phoneSchema,
  registrationNumber: optionalText(40),
  categoryIds: z.array(uuidSchema).max(15, "max"),
  hours: z.record(z.enum(DAYS), z.object({ open: hhmm, close: hhmm }).nullable()).optional(),
});

export const adminBusinessDecisionSchema = z.object({
  businessId: uuidSchema,
  to: z.enum(["under_review", "approved", "rejected", "suspended"]),
  note: optionalText(1000),
});

// --- Products --------------------------------------------------------------
export const productSchema = z
  .object({
    title: trimmed(120).min(3, "required"),
    description: trimmed(5000).min(20, "description_min"),
    categoryId: uuidSchema,
    cityId: uuidSchema,
    condition: z.enum(["new", "like_new", "good", "fair"]).optional().or(z.literal("").transform(() => undefined)),
    pricingMode: z.enum(["priced", "quote"]),
    priceHour: optionalMadAmount,
    priceDay: optionalMadAmount,
    priceWeek: optionalMadAmount,
    totalQuantity: intIn(1, 100000),
    unavailableQuantity: intIn(0, 100000),
    minRentalHours: z
      .string()
      .optional()
      .transform((v) => (v ? Number(v) : null))
      .pipe(z.number().int("number").min(1, "min").max(8760, "max").nullable()),
    deposit: optionalMadAmount,
    rentalConditions: optionalText(3000),
    pickupAvailable: checkbox,
    deliveryAvailable: checkbox,
    deliveryInfo: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (v.unavailableQuantity > v.totalQuantity) {
      ctx.addIssue({ code: "custom", path: ["unavailableQuantity"], message: "unavailable_gt_total" });
    }
    if (v.pricingMode === "priced" && !v.priceHour && !v.priceDay && !v.priceWeek) {
      ctx.addIssue({ code: "custom", path: ["priceDay"], message: "price_required" });
    }
    if (!v.pickupAvailable && !v.deliveryAvailable) {
      ctx.addIssue({ code: "custom", path: ["pickupAvailable"], message: "fulfillment_required" });
    }
  });

// --- Availability ------------------------------------------------------------
export const blockSchema = z.object({
  productId: uuidSchema,
  kind: z.enum(["external_reservation", "maintenance", "blocked"]),
  quantity: intIn(1, 100000),
  startsAt: localDateTime,
  endsAt: localDateTime,
  note: optionalText(300),
});

// --- Requests & quotes -------------------------------------------------------
export const rentalRequestSchema = z.object({
  productId: uuidSchema,
  type: z.enum(["reservation", "quote"]),
  quantity: intIn(1, 100000),
  startsAt: localDateTime,
  endsAt: localDateTime,
  fulfillment: z.enum(["pickup", "delivery", "either"]).optional(),
  message: optionalText(1500),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "invalid"),
});

export const requestResponseSchema = z.object({
  requestId: uuidSchema,
  action: z.enum(["accept", "reject", "request_info"]),
  note: optionalText(1500),
});

export const quoteSchema = z.object({
  requestId: uuidSchema,
  startsAt: localDateTime,
  endsAt: localDateTime,
  items: z
    .array(
      z.object({
        productId: uuidSchema,
        quantity: intIn(1, 100000),
        amount: madAmount,
      }),
    )
    .min(1, "required")
    .max(10, "max"),
  fees: z
    .array(z.object({ label: trimmed(80).min(2, "required"), amount: madAmount }))
    .max(5, "max"),
  conditions: optionalText(3000),
  validDays: intIn(1, 30),
});

// --- Reservations ------------------------------------------------------------
export const reservationActionSchema = z.object({
  reservationId: uuidSchema,
  action: z.enum(["handover", "return", "cancel"]),
  reason: optionalText(500),
});

// --- Messaging, reviews, reports ---------------------------------------------
export const messageSchema = z.object({
  conversationId: uuidSchema,
  body: z.string().trim().min(1, "required").max(4000, "too_long"),
});

export const startConversationSchema = z.object({
  businessId: uuidSchema,
  productId: uuidSchema.optional(),
  body: z.string().trim().min(1, "required").max(4000, "too_long"),
});

export const reviewSchema = z.object({
  reservationId: uuidSchema,
  rating: intIn(1, 5),
  body: optionalText(2000),
});

export const reviewResponseSchema = z.object({
  reviewId: uuidSchema,
  response: z.string().trim().min(2, "required").max(1500, "too_long"),
});

export const reportSchema = z.object({
  targetType: z.enum(["product", "business", "review", "conversation", "user"]),
  targetId: z.string().trim().min(1).max(64),
  reason: z.enum(["fraud", "inappropriate", "spam", "misleading", "harassment", "safety", "other"]),
  details: optionalText(1500),
});

export const reportDecisionSchema = z.object({
  reportId: uuidSchema,
  status: z.enum(["in_review", "resolved", "dismissed"]),
  note: optionalText(1500),
});

// --- Admin reference data ----------------------------------------------------
export const categorySchema = z.object({
  id: uuidSchema.optional(),
  parentId: z
    .string()
    .optional()
    .transform((v) => v || null)
    .pipe(uuidSchema.nullable()),
  slug: slugSchema,
  nameFr: trimmed(80).min(2, "required"),
  nameAr: trimmed(80).min(2, "required"),
  nameEn: trimmed(80).min(2, "required"),
  descriptionFr: optionalText(500),
  descriptionAr: optionalText(500),
  descriptionEn: optionalText(500),
  icon: z.string().regex(/^[a-z-]{2,30}$/, "invalid"),
  sortOrder: intIn(0, 10000),
  isActive: checkbox,
});

export const attributeSchema = z.object({
  id: uuidSchema.optional(),
  categoryId: uuidSchema,
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/, "attribute_key"),
  labelFr: trimmed(60).min(1, "required"),
  labelAr: trimmed(60).min(1, "required"),
  labelEn: trimmed(60).min(1, "required"),
  type: z.enum(["text", "number", "boolean", "select"]),
  /** One option per line: value|label fr|label ar|label en */
  options: z.string().max(4000).optional(),
  unit: optionalText(12),
  isRequired: checkbox,
  isFilterable: checkbox,
  sortOrder: intIn(0, 10000),
  isActive: checkbox,
});

export const citySchema = z.object({
  id: uuidSchema.optional(),
  slug: slugSchema,
  nameFr: trimmed(80).min(2, "required"),
  nameAr: trimmed(80).min(2, "required"),
  nameEn: trimmed(80).min(2, "required"),
  region: optionalText(80),
  sortOrder: intIn(0, 10000),
  isActive: checkbox,
});

export const planSchema = z.object({
  id: uuidSchema.optional(),
  code: z.string().trim().regex(/^[a-z0-9_]{2,30}$/, "invalid"),
  nameFr: trimmed(60).min(2, "required"),
  nameAr: trimmed(60).min(2, "required"),
  nameEn: trimmed(60).min(2, "required"),
  price: optionalMadAmount,
  billingInterval: z.enum(["month", "year"]).optional().or(z.literal("").transform(() => undefined)),
  trialDays: intIn(0, 365),
  maxPublishedProducts: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().min(0).max(100000).nullable()),
  featuredPlacement: checkbox,
  isActive: checkbox,
  sortOrder: intIn(0, 1000),
});

/** Flattens zod issues to `{ field: messageKey }`. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message && /^[a-z_]+$/.test(issue.message) ? issue.message : "invalid";
  }
  return out;
}

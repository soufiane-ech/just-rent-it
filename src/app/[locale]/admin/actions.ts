"use server";

import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { formToObject, parseForm, runAction } from "@/server/actions/run";
import { requireAdminForAction } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/rate-limit";
import { adminSetUserSuspended } from "@/server/services/admin";
import { adminDecideBusiness, adminSetVerified } from "@/server/services/businesses";
import { adminSaveAttribute, adminSaveCategory, adminSaveCity, parseAttributeOptions } from "@/server/services/catalog";
import { moderationHideMessage } from "@/server/services/messaging";
import { adminModerateProduct } from "@/server/services/products";
import { adminUpdateReport } from "@/server/services/reports";
import { adminCancelReservation } from "@/server/services/reservations";
import { adminSetReviewStatus } from "@/server/services/reviews";
import { adminSavePlan, adminSetBusinessSubscription } from "@/server/services/subscriptions";
import {
  adminBusinessDecisionSchema,
  attributeSchema,
  categorySchema,
  citySchema,
  planSchema,
  reportDecisionSchema,
  uuidSchema,
} from "@/server/validation";

/**
 * Administration Server Actions. Each one re-checks: authenticated, role = admin (from the
 * database), and 2FA enabled (requireAdminForAction). Every change is written to audit_logs by
 * the service layer.
 */

async function admin() {
  const a = await requireAdminForAction();
  await enforceRateLimit("mutation", a.id);
  return a;
}

const note = z.string().trim().max(1500).optional().transform((v) => v || null);

export async function decideBusinessAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = parseForm(adminBusinessDecisionSchema, form);
    await adminDecideBusiness(a, input.businessId, input.to, input.note);
    return { message: `business_${input.to}` };
  });
}

export async function setVerifiedAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const { businessId, verified } = z.object({ businessId: uuidSchema, verified: z.enum(["1", "0"]) }).parse(formToObject(form));
    await adminSetVerified(a, businessId, verified === "1");
    return { message: verified === "1" ? "businessVerified" : "businessUnverified" };
  });
}

export async function moderateProductAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z.object({ productId: uuidSchema, to: z.enum(["published", "rejected", "unpublished"]), note }).parse(formToObject(form));
    await adminModerateProduct(a, input.productId, input.to, input.note);
    return { message: `product_${input.to}` };
  });
}

export async function suspendUserAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z.object({ userId: z.string().min(1).max(64), suspend: z.enum(["1", "0"]), reason: note }).parse(formToObject(form));
    await adminSetUserSuspended(a, input.userId, input.suspend === "1", input.reason);
    return { message: input.suspend === "1" ? "userSuspended" : "userReactivated" };
  });
}

export async function updateReportAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = parseForm(reportDecisionSchema, form);
    await adminUpdateReport(a, input.reportId, input.status, input.note);
    return { message: "reportUpdated" };
  });
}

export async function hideMessageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z.object({ conversationId: uuidSchema, messageId: uuidSchema, hidden: z.enum(["1", "0"]) }).parse(formToObject(form));
    await moderationHideMessage(a, input.conversationId, input.messageId, input.hidden === "1");
  });
}

export async function reviewStatusAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z.object({ reviewId: uuidSchema, status: z.enum(["published", "hidden"]), note }).parse(formToObject(form));
    await adminSetReviewStatus(a, input.reviewId, input.status, input.note);
    return { message: "reviewUpdated" };
  });
}

export async function cancelReservationAdminAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z.object({ reservationId: uuidSchema, reason: z.string().trim().min(5, "required").max(500) }).parse(formToObject(form));
    await adminCancelReservation(a, input.reservationId, input.reason);
    return { message: "reservation_cancel" };
  });
}

export async function saveCategoryAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = parseForm(categorySchema, form);
    await adminSaveCategory(a.id, input);
    return { message: "saved" };
  });
}

export async function saveAttributeAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const { options, ...input } = parseForm(attributeSchema, form);
    await adminSaveAttribute(a.id, { ...input, options: parseAttributeOptions(options) });
    return { message: "saved" };
  });
}

export async function saveCityAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = parseForm(citySchema, form);
    await adminSaveCity(a.id, input);
    return { message: "saved" };
  });
}

export async function savePlanAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = parseForm(planSchema, form);
    await adminSavePlan(a, input);
    return { message: "saved" };
  });
}

export async function setSubscriptionAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const a = await admin();
    const input = z
      .object({
        businessId: uuidSchema,
        planId: uuidSchema,
        status: z.enum(["complimentary", "trialing", "active", "past_due", "cancelled", "expired"]),
      })
      .parse(formToObject(form));
    await adminSetBusinessSubscription(a, input.businessId, input.planId, input.status);
    return { message: "saved" };
  });
}

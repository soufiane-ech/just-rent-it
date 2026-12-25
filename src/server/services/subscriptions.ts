import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { audit } from "../audit";
import type { Viewer } from "../auth/session";
import { db } from "../db";
import { businesses, businessSubscriptions, type PlanFeatures, subscriptionPlans } from "../db/schema";
import { env } from "../env";
import { AppError } from "../errors";

/**
 * Subscription foundation. Monetization is OFF at launch: FEATURE_MONETIZATION is a server-side
 * environment flag (cannot be toggled from the admin UI) and, while it is false, prices are never
 * displayed to professionals and no payment flow exists.
 */
export function monetizationEnabled() {
  return env().FEATURE_MONETIZATION === true;
}

export async function listPlans() {
  return db.select().from(subscriptionPlans).orderBy(asc(subscriptionPlans.sortOrder));
}

export async function getBusinessSubscription(businessId: string) {
  const [row] = await db
    .select({ subscription: businessSubscriptions, plan: subscriptionPlans })
    .from(businessSubscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, businessSubscriptions.planId))
    .where(eq(businessSubscriptions.businessId, businessId));
  return row ?? null;
}

export async function adminSavePlan(
  admin: Viewer,
  input: {
    id?: string;
    code: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
    price: number | null;
    billingInterval?: "month" | "year";
    trialDays: number;
    maxPublishedProducts: number | null;
    featuredPlacement: boolean;
    isActive: boolean;
    sortOrder: number;
  },
) {
  const features: PlanFeatures = { maxPublishedProducts: input.maxPublishedProducts, featuredPlacement: input.featuredPlacement };
  const values = {
    code: input.code,
    nameFr: input.nameFr,
    nameAr: input.nameAr,
    nameEn: input.nameEn,
    priceCents: input.price,
    billingInterval: input.billingInterval ?? null,
    trialDays: input.trialDays,
    features,
    isActive: input.isActive,
    sortOrder: input.sortOrder,
    updatedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const res = await tx.update(subscriptionPlans).set(values).where(eq(subscriptionPlans.id, id)).returning({ id: subscriptionPlans.id });
      if (!res[0]) throw new AppError("not_found");
    } else {
      const [row] = await tx.insert(subscriptionPlans).values(values).returning({ id: subscriptionPlans.id });
      id = row!.id;
    }
    await audit({ actorId: admin.id, actorRole: "admin", action: input.id ? "plan.update" : "plan.create", targetType: "subscription_plan", targetId: id, changes: { code: input.code, priceCents: input.price, isActive: input.isActive } }, tx);
  });
}

export async function adminListBusinessSubscriptions() {
  return db
    .select({ subscription: businessSubscriptions, plan: subscriptionPlans, businessName: businesses.name, businessId: businesses.id })
    .from(businessSubscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, businessSubscriptions.planId))
    .innerJoin(businesses, eq(businesses.id, businessSubscriptions.businessId))
    .orderBy(desc(businessSubscriptions.updatedAt))
    .limit(200);
}

export async function adminSetBusinessSubscription(
  admin: Viewer,
  businessId: string,
  planId: string,
  status: "complimentary" | "trialing" | "active" | "past_due" | "cancelled" | "expired",
) {
  // Paid statuses only make sense once monetization is switched on server-side.
  if (!monetizationEnabled() && (status === "active" || status === "past_due")) throw new AppError("forbidden");
  await db.transaction(async (tx) => {
    const [plan] = await tx.select().from(subscriptionPlans).where(eq(subscriptionPlans.id, planId));
    if (!plan) throw new AppError("not_found");
    const now = new Date();
    await tx
      .insert(businessSubscriptions)
      .values({
        businessId,
        planId,
        status,
        currentPeriodStart: now,
        trialEndsAt: status === "trialing" && plan.trialDays ? new Date(now.getTime() + plan.trialDays * 86_400_000) : null,
      })
      .onConflictDoUpdate({
        target: businessSubscriptions.businessId,
        set: {
          planId,
          status,
          updatedAt: now,
          trialEndsAt: status === "trialing" && plan.trialDays ? new Date(now.getTime() + plan.trialDays * 86_400_000) : null,
        },
      });
    await audit({ actorId: admin.id, actorRole: "admin", action: "subscription.set", targetType: "business", targetId: businessId, changes: { planId, status } }, tx);
  });
}

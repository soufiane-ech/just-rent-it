import "server-only";
import { and, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { cache } from "react";
import { businessCapabilities } from "@/domain/permissions";
import { businessMachine, type BusinessStatus } from "@/domain/state-machines";
import { escapeLike, slugify } from "@/lib/normalize";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { db, withRls } from "../db";
import {
  businessCategories,
  businesses,
  businessMembers,
  businessStatusEvents,
  businessSubscriptions,
  categories,
  cities,
  type OpeningHours,
  products,
  subscriptionPlans,
  users,
  verificationDocuments,
} from "../db/schema";
import { AppError } from "../errors";
import { slugSuffix } from "../references";
import { storage } from "../storage";
import { deleteStoredImage, processAndStoreDocument, processAndStoreImage, safeFileName } from "../storage/images";
import { kickEmailOutbox, notify } from "./notifications";
import { refreshSearchTextForBusiness } from "./products";

export type BusinessProfileInput = {
  name: string;
  description: string | null;
  cityId: string;
  address: string | null;
  serviceArea: string | null;
  publicPhone: string | null;
  whatsappPhone: string | null;
  publicEmail: string | null;
  website: string | null;
  rentalConditions: string | null;
  contactPersonName: string;
  professionalEmail: string;
  professionalPhone: string;
  registrationNumber: string | null;
  categoryIds: string[];
  hours?: OpeningHours;
};

/** Creates (first save) or updates the professional's business profile. */
export async function saveBusinessProfile(viewer: Viewer, input: BusinessProfileInput) {
  if (viewer.accountType !== "professional") throw new AppError("forbidden");
  const [city] = await db.select({ id: cities.id }).from(cities).where(and(eq(cities.id, input.cityId), eq(cities.isActive, true)));
  if (!city) throw new AppError("validation", { cityId: "invalid" });
  const validCategories = input.categoryIds.length
    ? await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(inArray(categories.id, input.categoryIds), eq(categories.isActive, true)))
    : [];

  const { categoryIds: _c, hours, ...fields } = input;
  void _c;
  return db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ businessId: businessMembers.businessId, status: businesses.status })
      .from(businessMembers)
      .innerJoin(businesses, eq(businesses.id, businessMembers.businessId))
      .where(eq(businessMembers.userId, viewer.id))
      .for("update", { of: businesses });

    let businessId: string;
    if (!membership) {
      const [created] = await tx
        .insert(businesses)
        .values({ ...fields, openingHours: hours ?? null, slug: `${slugify(input.name, "loueur")}-${slugSuffix()}` })
        .returning({ id: businesses.id });
      businessId = created!.id;
      await tx.insert(businessMembers).values({ businessId, userId: viewer.id, role: "owner" });
      await tx.insert(businessStatusEvents).values({ businessId, actorId: viewer.id, fromStatus: null, toStatus: "draft" });
    } else {
      if (!businessCapabilities(membership.status as BusinessStatus).editProfile) throw new AppError("forbidden");
      businessId = membership.businessId;
      await tx
        .update(businesses)
        .set({ ...fields, openingHours: hours ?? null, updatedAt: new Date() })
        .where(eq(businesses.id, businessId));
    }
    await tx.delete(businessCategories).where(eq(businessCategories.businessId, businessId));
    if (validCategories.length) {
      await tx.insert(businessCategories).values(validCategories.map((c) => ({ businessId, categoryId: c.id })));
    }
    await refreshSearchTextForBusiness(tx, businessId);
    return businessId;
  });
}

export async function submitBusinessForReview(ctx: BusinessContext) {
  const b = ctx.business;
  businessMachine.assert(b.status as BusinessStatus, "submitted", "business");
  const missing: Record<string, string> = {};
  if (!b.cityId) missing.cityId = "required";
  if (!b.description || b.description.length < 40) missing.description = "description_min";
  if (!b.professionalPhone) missing.professionalPhone = "required";
  if (!b.publicPhone && !b.whatsappPhone) missing.publicPhone = "contact_required";
  const [cat] = await db.select({ id: businessCategories.categoryId }).from(businessCategories).where(eq(businessCategories.businessId, b.id)).limit(1);
  if (!cat) missing.categoryIds = "required";
  if (Object.keys(missing).length) throw new AppError("validation", missing);

  await db.transaction(async (tx) => {
    const res = await tx
      .update(businesses)
      .set({ status: "submitted", submittedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(businesses.id, b.id), eq(businesses.status, b.status)))
      .returning({ id: businesses.id });
    if (res.length === 0) throw new AppError("conflict");
    await tx.insert(businessStatusEvents).values({ businessId: b.id, actorId: ctx.viewer.id, fromStatus: b.status, toStatus: "submitted" });
    const admins = await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    await notify(tx, {
      userIds: admins.map((a) => a.id),
      type: "business_submitted",
      href: `/admin/businesses/${b.id}`,
      payload: { businessName: b.name },
      dedupeKey: `business-submitted:${b.id}:${Date.now()}`,
    });
  });
}

export async function uploadBusinessImage(ctx: BusinessContext, kind: "logo" | "cover", file: File) {
  if (!ctx.can.editProfile) throw new AppError("forbidden");
  const stored = await processAndStoreImage(file, kind, `businesses/${ctx.business.id}`);
  const previous = kind === "logo" ? ctx.business.logoKey : ctx.business.coverKey;
  await db
    .update(businesses)
    .set(kind === "logo" ? { logoKey: stored.key, updatedAt: new Date() } : { coverKey: stored.key, updatedAt: new Date() })
    .where(eq(businesses.id, ctx.business.id));
  if (previous) await deleteStoredImage(previous, kind).catch(() => {});
}

// --- Verification documents (private) -------------------------------------------

const MAX_DOCUMENTS = 5;

export async function addVerificationDocument(ctx: BusinessContext, file: File) {
  if (!ctx.can.editProfile && ctx.business.status !== "submitted") throw new AppError("forbidden");
  const existing = await withRls({ userId: ctx.viewer.id, context: "user" }, (tx) =>
    tx.select({ id: verificationDocuments.id }).from(verificationDocuments).where(eq(verificationDocuments.businessId, ctx.business.id)),
  );
  if (existing.length >= MAX_DOCUMENTS) throw new AppError("too_many_files");
  const stored = await processAndStoreDocument(file, ctx.business.id);
  await withRls({ userId: ctx.viewer.id, context: "user" }, (tx) =>
    tx.insert(verificationDocuments).values({
      businessId: ctx.business.id,
      storageKey: stored.key,
      fileName: safeFileName(file.name),
      mimeType: stored.mimeType,
      sizeBytes: stored.size,
      uploadedBy: ctx.viewer.id,
    }),
  );
}

export async function listOwnDocuments(ctx: BusinessContext) {
  return withRls({ userId: ctx.viewer.id, context: "user" }, (tx) =>
    tx
      .select({ id: verificationDocuments.id, fileName: verificationDocuments.fileName, sizeBytes: verificationDocuments.sizeBytes, createdAt: verificationDocuments.createdAt })
      .from(verificationDocuments)
      .where(eq(verificationDocuments.businessId, ctx.business.id))
      .orderBy(desc(verificationDocuments.createdAt)),
  );
}

export async function deleteOwnDocument(ctx: BusinessContext, documentId: string) {
  const doc = await withRls({ userId: ctx.viewer.id, context: "user" }, async (tx) => {
    const [d] = await tx
      .delete(verificationDocuments)
      .where(and(eq(verificationDocuments.id, documentId), eq(verificationDocuments.businessId, ctx.business.id)))
      .returning({ key: verificationDocuments.storageKey });
    return d;
  });
  if (!doc) throw new AppError("not_found");
  await storage().delete("private", doc.key);
}

/** Admin-only document listing (RLS also requires the DB-side admin role). */
export async function adminListDocuments(adminId: string, businessId: string) {
  return withRls({ userId: adminId, context: "user" }, (tx) =>
    tx.select().from(verificationDocuments).where(eq(verificationDocuments.businessId, businessId)).orderBy(desc(verificationDocuments.createdAt)),
  );
}

export async function adminGetDocument(adminId: string, documentId: string) {
  return withRls({ userId: adminId, context: "user" }, async (tx) => {
    const [d] = await tx.select().from(verificationDocuments).where(eq(verificationDocuments.id, documentId)).limit(1);
    return d ?? null;
  });
}

// --- Administration -------------------------------------------------------------

export async function adminDecideBusiness(admin: Viewer, businessId: string, to: BusinessStatus, note: string | null) {
  if ((to === "rejected" || to === "suspended") && !note) throw new AppError("validation", { note: "required" });
  await db.transaction(async (tx) => {
    const [b] = await tx.select().from(businesses).where(eq(businesses.id, businessId)).for("update");
    if (!b) throw new AppError("not_found");
    businessMachine.assert(b.status as BusinessStatus, to, "admin");
    const now = new Date();
    await tx
      .update(businesses)
      .set({
        status: to,
        reviewNote: note,
        updatedAt: now,
        ...(to === "approved" ? { approvedAt: b.approvedAt ?? now, suspendedAt: null } : {}),
        ...(to === "suspended" ? { suspendedAt: now } : {}),
      })
      .where(eq(businesses.id, businessId));
    await tx.insert(businessStatusEvents).values({ businessId, actorId: admin.id, fromStatus: b.status, toStatus: to, note });
    await audit(
      { actorId: admin.id, actorRole: "admin", action: `business.${to}`, targetType: "business", targetId: businessId, changes: { from: b.status, to }, reason: note },
      tx,
    );
    if (to === "approved") {
      const [plan] = await tx.select({ id: subscriptionPlans.id }).from(subscriptionPlans).where(eq(subscriptionPlans.isDefault, true)).limit(1);
      if (plan) {
        await tx
          .insert(businessSubscriptions)
          .values({ businessId, planId: plan.id, status: "complimentary", currentPeriodStart: now })
          .onConflictDoNothing();
      }
    }
    const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, businessId));
    if (to === "approved" || to === "rejected" || to === "suspended") {
      const reactivated = to === "approved" && b.status === "suspended";
      await notify(tx, {
        userIds: members.map((m) => m.userId),
        type: reactivated ? "business_reactivated" : to === "approved" ? "business_approved" : to === "rejected" ? "business_rejected" : "business_suspended",
        href: "/pro",
        payload: { businessName: b.name },
        email: to === "approved" ? "businessApproved" : to === "rejected" ? "businessRejected" : "businessSuspended",
        dedupeKey: `business-${to}:${businessId}:${now.getTime()}`,
      });
    }
  });
  kickEmailOutbox();
}

export async function adminSetVerified(admin: Viewer, businessId: string, verified: boolean) {
  await db.transaction(async (tx) => {
    const res = await tx
      .update(businesses)
      .set({ verifiedAt: verified ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(businesses.id, businessId), eq(businesses.status, "approved")))
      .returning({ id: businesses.id });
    if (res.length === 0) throw new AppError("invalid_transition");
    await audit({ actorId: admin.id, actorRole: "admin", action: verified ? "business.verify" : "business.unverify", targetType: "business", targetId: businessId }, tx);
  });
}

export async function adminListBusinesses(opts: { status?: BusinessStatus; q?: string; page: number }) {
  const pageSize = 25;
  const where = and(
    opts.status ? eq(businesses.status, opts.status) : undefined,
    opts.q ? or(ilike(businesses.name, `%${escapeLike(opts.q)}%`), ilike(businesses.professionalEmail, `%${escapeLike(opts.q)}%`)) : undefined,
  );
  const rows = await db
    .select({
      id: businesses.id,
      name: businesses.name,
      slug: businesses.slug,
      status: businesses.status,
      submittedAt: businesses.submittedAt,
      createdAt: businesses.createdAt,
      verifiedAt: businesses.verifiedAt,
      cityName: cities.nameFr,
      productCount: sql<number>`(select count(*)::int from products p where p.business_id = ${businesses.id} and p.status = 'published')`,
    })
    .from(businesses)
    .leftJoin(cities, eq(cities.id, businesses.cityId))
    .where(where)
    .orderBy(desc(sql`coalesce(${businesses.submittedAt}, ${businesses.createdAt})`))
    .limit(pageSize + 1)
    .offset((opts.page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function adminGetBusiness(businessId: string) {
  const [row] = await db
    .select({ business: businesses, city: cities })
    .from(businesses)
    .leftJoin(cities, eq(cities.id, businesses.cityId))
    .where(eq(businesses.id, businessId))
    .limit(1);
  if (!row) return null;
  const [history, cats, members] = await Promise.all([
    db
      .select({ event: businessStatusEvents, actorName: users.name })
      .from(businessStatusEvents)
      .leftJoin(users, eq(users.id, businessStatusEvents.actorId))
      .where(eq(businessStatusEvents.businessId, businessId))
      .orderBy(desc(businessStatusEvents.createdAt)),
    db
      .select({ id: categories.id, nameFr: categories.nameFr })
      .from(businessCategories)
      .innerJoin(categories, eq(categories.id, businessCategories.categoryId))
      .where(eq(businessCategories.businessId, businessId)),
    db
      .select({ id: users.id, name: users.name, email: users.email, role: businessMembers.role })
      .from(businessMembers)
      .innerJoin(users, eq(users.id, businessMembers.userId))
      .where(eq(businessMembers.businessId, businessId)),
  ]);
  return { ...row, history, categories: cats, members };
}

// --- Public -------------------------------------------------------------------------

export const getPublicBusinessBySlug = cache(async (slug: string) => {
  const [row] = await db
    .select({ business: businesses, city: cities })
    .from(businesses)
    .leftJoin(cities, eq(cities.id, businesses.cityId))
    .where(and(eq(businesses.slug, slug), eq(businesses.status, "approved")))
    .limit(1);
  if (!row) return null;
  const cats = await db
    .select({ category: categories })
    .from(businessCategories)
    .innerJoin(categories, eq(categories.id, businessCategories.categoryId))
    .where(and(eq(businessCategories.businessId, row.business.id), eq(categories.isActive, true)));
  // Strip private verification fields before returning to public pages.
  const {
    contactPersonName: _a,
    professionalEmail: _b,
    professionalPhone: _c,
    registrationNumber: _d,
    reviewNote: _e,
    ...publicBusiness
  } = row.business;
  void [_a, _b, _c, _d, _e];
  return { business: publicBusiness, city: row.city, categories: cats.map((c) => c.category) };
});

export type PublicBusiness = NonNullable<Awaited<ReturnType<typeof getPublicBusinessBySlug>>>["business"];

/** Approved businesses with at least one published listing (homepage / directory). */
export async function listShowcaseBusinesses(limit = 8) {
  return db
    .select({
      id: businesses.id,
      slug: businesses.slug,
      name: businesses.name,
      logoKey: businesses.logoKey,
      verifiedAt: businesses.verifiedAt,
      ratingAvg: businesses.ratingAvg,
      ratingCount: businesses.ratingCount,
      city: cities,
      productCount: sql<number>`count(${products.id})::int`,
    })
    .from(businesses)
    .innerJoin(products, and(eq(products.businessId, businesses.id), eq(products.status, "published")))
    .leftJoin(cities, eq(cities.id, businesses.cityId))
    .where(eq(businesses.status, "approved"))
    .groupBy(businesses.id, cities.id)
    .orderBy(desc(sql`${businesses.verifiedAt} is not null`), desc(sql`count(${products.id})`))
    .limit(limit);
}

export async function listApprovedBusinessSlugs() {
  return db
    .select({ slug: businesses.slug, updatedAt: businesses.updatedAt })
    .from(businesses)
    .where(and(eq(businesses.status, "approved"), isNotNull(businesses.approvedAt)));
}

export async function businessCategoryIds(businessId: string) {
  const rows = await db.select({ id: businessCategories.categoryId }).from(businessCategories).where(eq(businessCategories.businessId, businessId));
  return rows.map((r) => r.id);
}

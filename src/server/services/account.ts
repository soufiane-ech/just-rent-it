import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { audit } from "../audit";
import type { Viewer } from "../auth/session";
import { applyRls, db } from "../db";
import {
  accounts,
  businesses,
  businessMembers,
  favorites,
  notifications,
  products,
  quotes,
  rentalRequests,
  reservations,
  sessions,
  twoFactors,
  userPreferences,
  users,
  verificationDocuments,
  verifications,
} from "../db/schema";
import { AppError } from "../errors";
import { storage } from "../storage";

export async function updateProfile(viewer: Viewer, input: { name: string; phone: string | null; locale: "fr" | "ar" | "en" }) {
  await db.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, viewer.id));
}

export async function hasPasswordCredential(userId: string) {
  const [a] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
    .limit(1);
  return Boolean(a);
}

/**
 * Account deletion (right to erasure, Law 09-08). Personal data is erased or anonymised; records
 * that other parties legitimately rely on (reservations, reviews, messages they received) are kept
 * but no longer linked to identifiable data. Blocked while rentals are active.
 * The caller MUST have re-authenticated the user (password or very recent sign-in).
 */
export async function deleteAccount(viewer: Viewer) {
  const membership = await db
    .select({ businessId: businessMembers.businessId, role: businessMembers.role })
    .from(businessMembers)
    .where(eq(businessMembers.userId, viewer.id));
  const businessIds = membership.map((m) => m.businessId);

  const [active] = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(
      and(
        inArray(reservations.status, ["confirmed", "in_progress"]),
        businessIds.length
          ? sql`(${reservations.customerId} = ${viewer.id} OR ${reservations.businessId} IN ${businessIds})`
          : eq(reservations.customerId, viewer.id),
      ),
    )
    .limit(1);
  if (active) throw new AppError("active_reservations");

  const documentKeys: string[] = [];
  await db.transaction(async (tx) => {
    await applyRls(tx, { userId: null, context: "system" });
    const now = new Date();
    // Close the user's open requests and outstanding quotes.
    await tx
      .update(rentalRequests)
      .set({ status: "cancelled", updatedAt: now })
      .where(and(eq(rentalRequests.customerId, viewer.id), inArray(rentalRequests.status, ["pending", "info_requested", "quoted"])));
    await tx.update(quotes).set({ status: "declined", respondedAt: now }).where(and(eq(quotes.customerId, viewer.id), eq(quotes.status, "sent")));

    for (const m of membership) {
      if (m.role !== "owner") continue;
      await tx
        .update(businesses)
        .set({ status: "suspended", suspendedAt: now, reviewNote: "Owner account deleted", updatedAt: now })
        .where(eq(businesses.id, m.businessId));
      await tx
        .update(products)
        .set({ status: "unpublished", updatedAt: now })
        .where(and(eq(products.businessId, m.businessId), eq(products.status, "published")));
      await tx
        .update(rentalRequests)
        .set({ status: "cancelled", updatedAt: now })
        .where(and(eq(rentalRequests.businessId, m.businessId), inArray(rentalRequests.status, ["pending", "info_requested", "quoted"])));
      const docs = await tx
        .delete(verificationDocuments)
        .where(eq(verificationDocuments.businessId, m.businessId))
        .returning({ key: verificationDocuments.storageKey });
      documentKeys.push(...docs.map((d) => d.key));
      await tx
        .update(businesses)
        .set({ contactPersonName: null, professionalEmail: null, professionalPhone: null, registrationNumber: null })
        .where(eq(businesses.id, m.businessId));
    }

    await tx.delete(favorites).where(eq(favorites.userId, viewer.id));
    await tx.delete(notifications).where(eq(notifications.userId, viewer.id));
    await tx.delete(userPreferences).where(eq(userPreferences.userId, viewer.id));
    await tx.delete(twoFactors).where(eq(twoFactors.userId, viewer.id));
    await tx.delete(accounts).where(eq(accounts.userId, viewer.id));
    await tx.delete(sessions).where(eq(sessions.userId, viewer.id));
    await tx.delete(verifications).where(eq(verifications.identifier, viewer.email));
    await tx
      .update(users)
      .set({
        name: "—",
        email: `deleted-${viewer.id}@deleted.invalid`,
        emailVerified: false,
        image: null,
        phone: null,
        banned: true,
        banReason: "account_deleted",
        twoFactorEnabled: false,
        role: "user",
        deletedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, viewer.id));
    await audit({ actorId: viewer.id, actorRole: "customer", action: "account.deleted", targetType: "user", targetId: viewer.id }, tx);
  });
  for (const key of documentKeys) await storage().delete("private", key).catch(() => {});
}

/** A customer account may become professional (to create a business). Never the other way round. */
export async function becomeProfessional(viewer: Viewer) {
  if (viewer.accountType === "professional") return;
  await db.update(users).set({ accountType: "professional", updatedAt: new Date() }).where(eq(users.id, viewer.id));
  await audit({ actorId: viewer.id, actorRole: "customer", action: "account.became_professional", targetType: "user", targetId: viewer.id });
}

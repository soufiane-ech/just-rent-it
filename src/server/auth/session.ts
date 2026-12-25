import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { businessCapabilities, canAccessAdmin } from "@/domain/permissions";
import type { BusinessStatus } from "@/domain/state-machines";
import type { Locale } from "@/i18n/config";
import { db } from "../db";
import { businesses, businessMembers, users } from "../db/schema";
import { AppError } from "../errors";
import { auth } from "./auth";

export type Viewer = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  accountType: "customer" | "professional";
  locale: string;
  phone: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  image: string | null;
};

/**
 * Resolves the authenticated user from the session cookie, re-reading the AUTHORITATIVE user row
 * (role, ban, deletion) from the database on every request. Client-side state is never trusted.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  if (!session) return null;
  const [u] = await db.select().from(users).where(eq(users.id, session.user.id)).limit(1);
  if (!u || u.banned || u.deletedAt) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role === "admin" ? "admin" : "user",
    accountType: u.accountType === "professional" ? "professional" : "customer",
    locale: u.locale,
    phone: u.phone,
    emailVerified: u.emailVerified,
    twoFactorEnabled: u.twoFactorEnabled === true,
    image: u.image,
  };
});

export async function requireViewer(locale: Locale, next?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) {
    const qs = next ? `?next=${encodeURIComponent(next)}` : "";
    redirect(`/${locale}/auth/sign-in${qs}`);
  }
  return viewer;
}

/** For server actions: throws instead of redirecting. */
export async function requireViewerForAction(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new AppError("unauthenticated");
  return viewer;
}

export type BusinessContext = {
  viewer: Viewer;
  business: typeof businesses.$inferSelect;
  memberRole: "owner" | "manager";
  can: ReturnType<typeof businessCapabilities>;
};

export async function loadBusinessForUser(userId: string) {
  const [row] = await db
    .select({ business: businesses, role: businessMembers.role })
    .from(businessMembers)
    .innerJoin(businesses, eq(businesses.id, businessMembers.businessId))
    .where(eq(businessMembers.userId, userId))
    .limit(1);
  return row ?? null;
}

/** Business context of the authenticated professional, derived ONLY from server-side membership. */
export async function getBusinessContext(): Promise<BusinessContext | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const row = await loadBusinessForUser(viewer.id);
  if (!row) return null;
  return {
    viewer,
    business: row.business,
    memberRole: row.role,
    can: businessCapabilities(row.business.status as BusinessStatus),
  };
}

export async function requireBusinessForAction(): Promise<BusinessContext> {
  const ctx = await getBusinessContext();
  if (!ctx) throw new AppError((await getViewer()) ? "forbidden" : "unauthenticated");
  return ctx;
}

export async function requireAdminForAction(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new AppError("unauthenticated");
  if (!canAccessAdmin({ role: viewer.role, twoFactorEnabled: viewer.twoFactorEnabled, banned: false })) {
    throw new AppError(viewer.role === "admin" ? "two_factor_required" : "forbidden");
  }
  return viewer;
}

/** Page guard for /admin: non-admins get a 404 (the admin area is not advertised). */
export async function requireAdminPage(locale: Locale): Promise<Viewer> {
  const viewer = await requireViewer(locale, `/${locale}/admin`);
  if (viewer.role !== "admin") notFound();
  if (!viewer.twoFactorEnabled) redirect(`/${locale}/account/security?admin2fa=1`);
  return viewer;
}

/** Page guard for /pro pages that need an existing business (otherwise → onboarding). */
export async function requireBusinessPage(locale: Locale): Promise<BusinessContext> {
  await requireViewer(locale, `/${locale}/pro`);
  const ctx = await getBusinessContext();
  if (!ctx) redirect(`/${locale}/pro/onboarding`);
  return ctx;
}

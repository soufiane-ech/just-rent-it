import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { audit } from "../audit";
import type { Viewer } from "../auth/session";
import { db, withRls } from "../db";
import { businesses, businessMembers, conversations, products, rentalRequests, reports, reviews, users } from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { notify } from "./notifications";

type TargetType = "product" | "business" | "review" | "conversation" | "user";

/** Checks the target exists AND is something this user is legitimately able to report. */
async function assertReportable(viewer: Viewer, targetType: TargetType, targetId: string) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(targetId);
  if (targetType !== "user" && !isUuid) throw new AppError("not_found");
  switch (targetType) {
    case "product": {
      const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, targetId), eq(products.status, "published")));
      if (!p) throw new AppError("not_found");
      return;
    }
    case "business": {
      const [b] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, targetId), inArray(businesses.status, ["approved", "suspended"])));
      if (!b) throw new AppError("not_found");
      return;
    }
    case "review": {
      const [r] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.id, targetId));
      if (!r) throw new AppError("not_found");
      return;
    }
    case "conversation": {
      // Only a participant can report a conversation (RLS + explicit check).
      const ok = await withRls({ userId: viewer.id, context: "user" }, async (tx) => {
        const [c] = await tx.select({ id: conversations.id, customerId: conversations.customerId, businessId: conversations.businessId }).from(conversations).where(eq(conversations.id, targetId));
        if (!c) return false;
        if (c.customerId === viewer.id) return true;
        const [m] = await tx.select({ u: businessMembers.userId }).from(businessMembers).where(and(eq(businessMembers.businessId, c.businessId), eq(businessMembers.userId, viewer.id)));
        return Boolean(m);
      });
      if (!ok) throw new AppError("not_found");
      return;
    }
    case "user": {
      // Businesses may report customers who interacted with them (requests).
      const [m] = await db.select({ businessId: businessMembers.businessId }).from(businessMembers).where(eq(businessMembers.userId, viewer.id));
      if (!m) throw new AppError("forbidden");
      const [r] = await db
        .select({ id: rentalRequests.id })
        .from(rentalRequests)
        .where(and(eq(rentalRequests.businessId, m.businessId), eq(rentalRequests.customerId, targetId)))
        .limit(1);
      if (!r) throw new AppError("not_found");
      return;
    }
  }
}

export async function createReport(
  viewer: Viewer,
  input: { targetType: TargetType; targetId: string; reason: (typeof reports.$inferInsert)["reason"]; details: string | null },
) {
  await enforceRateLimit("createReport", viewer.id);
  await assertReportable(viewer, input.targetType, input.targetId);
  try {
    await db.insert(reports).values({ reporterId: viewer.id, ...input });
  } catch (err) {
    const mapped = mapDatabaseError(err);
    if (mapped?.code === "conflict") throw new AppError("already_reported");
    throw mapped ?? err;
  }
}

export async function adminListReports(opts: { status?: "open" | "in_review" | "resolved" | "dismissed"; type?: TargetType; page: number }) {
  const pageSize = 25;
  const rows = await db
    .select({ report: reports, reporterName: users.name, reporterEmail: users.email })
    .from(reports)
    .leftJoin(users, eq(users.id, reports.reporterId))
    .where(
      and(
        opts.status ? eq(reports.status, opts.status) : or(eq(reports.status, "open"), eq(reports.status, "in_review")),
        opts.type ? eq(reports.targetType, opts.type) : undefined,
      ),
    )
    .orderBy(desc(reports.createdAt))
    .limit(pageSize + 1)
    .offset((opts.page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function adminGetReport(reportId: string) {
  const [row] = await db
    .select({ report: reports, reporterName: users.name })
    .from(reports)
    .leftJoin(users, eq(users.id, reports.reporterId))
    .where(eq(reports.id, reportId));
  if (!row) return null;
  const r = row.report;
  let target: { label: string; href: string | null } | null = null;
  if (r.targetType === "product") {
    const [p] = await db.select({ title: products.title, id: products.id }).from(products).where(eq(products.id, r.targetId));
    target = p ? { label: p.title, href: `/admin/products/${p.id}` } : null;
  } else if (r.targetType === "business") {
    const [b] = await db.select({ name: businesses.name, id: businesses.id }).from(businesses).where(eq(businesses.id, r.targetId));
    target = b ? { label: b.name, href: `/admin/businesses/${b.id}` } : null;
  } else if (r.targetType === "review") {
    const [rv] = await db.select({ body: reviews.body, rating: reviews.rating }).from(reviews).where(eq(reviews.id, r.targetId));
    target = rv ? { label: `${rv.rating}/5 — ${(rv.body ?? "").slice(0, 120)}`, href: `/admin/reviews?focus=${r.targetId}` } : null;
  } else if (r.targetType === "user") {
    const [u] = await db.select({ name: users.name, id: users.id }).from(users).where(eq(users.id, r.targetId));
    target = u ? { label: u.name, href: `/admin/users?q=${encodeURIComponent(u.id)}` } : null;
  } else {
    target = { label: r.targetId, href: null };
  }
  return { ...row, target };
}

export async function adminUpdateReport(admin: Viewer, reportId: string, status: "in_review" | "resolved" | "dismissed", note: string | null) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(reports).where(eq(reports.id, reportId)).for("update");
    if (!r) throw new AppError("not_found");
    if (r.status === "resolved" || r.status === "dismissed") throw new AppError("invalid_transition");
    const closing = status !== "in_review";
    await tx
      .update(reports)
      .set({ status, moderatorId: admin.id, moderatorNote: note, updatedAt: new Date(), resolvedAt: closing ? new Date() : null })
      .where(eq(reports.id, reportId));
    await audit({ actorId: admin.id, actorRole: "admin", action: `report.${status}`, targetType: "report", targetId: reportId, changes: { from: r.status, to: status }, reason: note }, tx);
    if (closing) {
      await notify(tx, { userIds: [r.reporterId], type: "report_resolved", href: "/account/notifications", payload: {}, dedupeKey: `report-closed:${reportId}` });
    }
  });
}

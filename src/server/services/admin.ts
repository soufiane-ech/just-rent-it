import "server-only";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { escapeLike } from "@/lib/normalize";
import { audit } from "../audit";
import type { Viewer } from "../auth/session";
import { db } from "../db";
import { auditLogs, sessions, users } from "../db/schema";
import { AppError } from "../errors";

/** User search returns only the fields administrators need (data minimisation). */
export async function adminSearchUsers(q: string, page: number) {
  const pageSize = 25;
  const term = q.trim().slice(0, 100);
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      accountType: users.accountType,
      banned: users.banned,
      banReason: users.banReason,
      emailVerified: users.emailVerified,
      twoFactorEnabled: users.twoFactorEnabled,
      deletedAt: users.deletedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(term ? or(ilike(users.email, `%${escapeLike(term)}%`), ilike(users.name, `%${escapeLike(term)}%`), eq(users.id, term)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

/**
 * Suspends or reactivates a user account. Suspension revokes ALL sessions immediately.
 * Administrators cannot suspend themselves or other administrators (admin removal is a
 * server-side CLI operation, see docs/SECURITY.md).
 */
export async function adminSetUserSuspended(admin: Viewer, userId: string, suspended: boolean, reason: string | null) {
  if (userId === admin.id) throw new AppError("forbidden");
  if (suspended && !reason) throw new AppError("validation", { reason: "required" });
  await db.transaction(async (tx) => {
    const [u] = await tx.select({ role: users.role, deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId)).for("update");
    if (!u || u.deletedAt) throw new AppError("not_found");
    if (u.role === "admin") throw new AppError("forbidden");
    await tx
      .update(users)
      .set({ banned: suspended, banReason: suspended ? reason : null, updatedAt: new Date() })
      .where(eq(users.id, userId));
    if (suspended) await tx.delete(sessions).where(eq(sessions.userId, userId));
    await audit(
      { actorId: admin.id, actorRole: "admin", action: suspended ? "user.suspend" : "user.reactivate", targetType: "user", targetId: userId, reason },
      tx,
    );
  });
}

export async function adminListAuditLogs(opts: { targetType?: string; action?: string; page: number }) {
  const pageSize = 50;
  const rows = await db
    .select({ log: auditLogs, actorName: users.name, actorEmail: users.email })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .where(
      and(
        opts.targetType ? eq(auditLogs.targetType, opts.targetType) : undefined,
        opts.action ? ilike(auditLogs.action, `${escapeLike(opts.action)}%`) : undefined,
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize + 1)
    .offset((opts.page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function adminAuditTargetTypes() {
  const rows = await db.execute<{ target_type: string }>(sql`SELECT DISTINCT target_type FROM audit_logs ORDER BY 1`);
  return rows.map((r) => r.target_type);
}

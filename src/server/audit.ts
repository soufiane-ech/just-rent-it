import "server-only";
import type { DbOrTx } from "./db";
import { db } from "./db";
import { auditLogs } from "./db/schema";

export type AuditEntry = {
  actorId: string | null;
  actorRole: "admin" | "business" | "customer" | "system";
  action: string;
  targetType: string;
  targetId?: string | null;
  changes?: Record<string, unknown>;
  reason?: string | null;
};

/**
 * Appends an audit record. Pass the current transaction so the record is written atomically
 * with the change it describes. Never include secrets or private message contents.
 */
export async function audit(entry: AuditEntry, tx: DbOrTx = db) {
  await tx.insert(auditLogs).values({
    actorId: entry.actorId,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId ?? null,
    changes: entry.changes ?? null,
    reason: entry.reason ?? null,
  });
}

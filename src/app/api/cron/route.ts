import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { runMaintenance } from "@/server/services/maintenance";

export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const secret = env().CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * Scheduled maintenance (expiry of stale requests/quotes, reminders, retention, email outbox).
 * Called every 5–10 minutes by a system timer: `curl -X POST -H "Authorization: Bearer $CRON_SECRET"`.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return new NextResponse(null, { status: 401 });
  try {
    const result = await runMaintenance();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    logger.error("cron.failed", { error: err instanceof Error ? err.message : "unknown" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

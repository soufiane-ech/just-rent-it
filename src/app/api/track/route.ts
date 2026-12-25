import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { businesses, products } from "@/server/db/schema";
import { clientIp } from "@/server/http/client-ip";
import { visitorKey } from "@/server/http/visitor";
import { getViewer } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/rate-limit";
import { track } from "@/server/services/analytics";
import { AppError } from "@/server/errors";

const schema = z.object({
  kind: z.enum(["whatsapp", "phone"]),
  businessId: z.uuid(),
  productId: z.uuid().optional(),
});

/** Records WhatsApp / phone contact clicks (real events only, de-duplicated per visitor/day). */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (origin && appUrl && new URL(appUrl).origin !== origin) return new NextResponse(null, { status: 403 });
  try {
    await enforceRateLimit("trackEvent", await clientIp());
  } catch (err) {
    if (err instanceof AppError) return new NextResponse(null, { status: 429 });
    throw err;
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const { kind, businessId, productId } = parsed.data;
  const [b] = await db.select({ id: businesses.id }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.status, "approved")));
  if (!b) return new NextResponse(null, { status: 404 });
  let pid: string | null = null;
  if (productId) {
    const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.businessId, businessId)));
    pid = p?.id ?? null;
  }
  const viewer = await getViewer();
  await track({ type: kind === "whatsapp" ? "whatsapp_click" : "phone_click", businessId, productId: pid, userId: viewer?.id ?? null, visitorId: await visitorKey() });
  return new NextResponse(null, { status: 204 });
}

import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { estimateRental } from "@/domain/pricing";
import { validateRentalInterval, zonedLocalToUtc } from "@/domain/time";
import { db } from "@/server/db";
import { businesses, productPrices, products } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { clientIp } from "@/server/http/client-ip";
import { enforceRateLimit } from "@/server/rate-limit";
import { availableUnits } from "@/server/services/availability";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public availability check for a published listing. Returns whether the requested quantity is
 * available and a price ESTIMATE. It never reveals other customers' reservations — only a count.
 * The definitive check happens atomically when the business accepts a request.
 */
export async function GET(request: Request) {
  try {
    await enforceRateLimit("trackEvent", `avail:${await clientIp()}`);
  } catch (err) {
    if (err instanceof AppError) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    throw err;
  }
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId") ?? "";
  const start = zonedLocalToUtc(url.searchParams.get("start") ?? "");
  const end = zonedLocalToUtc(url.searchParams.get("end") ?? "");
  const quantity = Math.max(1, Math.min(100000, Number.parseInt(url.searchParams.get("qty") ?? "1", 10) || 1));
  if (!UUID_RE.test(productId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const [p] = await db
    .select({ id: products.id, minRentalHours: products.minRentalHours, pricingMode: products.pricingMode })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(and(eq(products.id, productId), eq(products.status, "published"), eq(businesses.status, "approved")));
  if (!p) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const intervalError = validateRentalInterval(start, end, { minRentalHours: p.minRentalHours });
  if (intervalError || !start || !end) return NextResponse.json({ error: intervalError ?? "invalid_dates" }, { status: 200 });
  const units = await availableUnits(db, p.id, start, end);
  if (!units) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const prices = p.pricingMode === "priced" ? await db.select({ unit: productPrices.unit, amountCents: productPrices.amountCents }).from(productPrices).where(eq(productPrices.productId, p.id)) : [];
  const estimate = prices.length ? estimateRental(prices, start, end, quantity, p.minRentalHours) : null;
  return NextResponse.json(
    {
      available: units.available >= quantity,
      // Exact remaining count is capped to avoid exposing a business's precise stock levels.
      remaining: Math.min(units.available, 10),
      estimate: estimate ? { totalCents: estimate.totalCents, lines: estimate.lines } : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

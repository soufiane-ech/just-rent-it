/**
 * Rental estimate calculation (documented in docs/ARCHITECTURE.md § Pricing).
 *
 * Rules:
 *  1. The billable duration is the requested duration, raised to the product's minimum rental
 *     duration if one is set.
 *  2. For each combination of the units the product offers (week, day, hour), the duration is
 *     split greedily from the largest unit, and the remainder is rounded UP to the smallest unit
 *     of that combination. Example with day+hour: 26 h → 1 day + 2 hours.
 *  3. The estimate is the CHEAPEST of those combinations, multiplied by the quantity.
 *  4. The result is an ESTIMATE shown to the customer. The binding amount is the one confirmed by
 *     the business (reservation acceptance or quote). Quote-only products have no estimate.
 * All arithmetic is integer centimes.
 */
import { multiplyCents, sumCents } from "./money";
import { DURATION } from "./time";

export type PriceUnit = "hour" | "day" | "week";
export type UnitPrice = { unit: PriceUnit; amountCents: number };

export type EstimateLine = { unit: PriceUnit; count: number; unitAmountCents: number; amountCents: number };
export type Estimate = {
  lines: EstimateLine[];
  perUnitCents: number;
  quantity: number;
  totalCents: number;
  billableMs: number;
};

const ORDER: PriceUnit[] = ["week", "day", "hour"];

function combinations(units: PriceUnit[]): PriceUnit[][] {
  const result: PriceUnit[][] = [];
  const n = units.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    result.push(units.filter((_, i) => mask & (1 << i)));
  }
  return result;
}

export function estimateRental(
  prices: readonly UnitPrice[],
  start: Date,
  end: Date,
  quantity: number,
  minRentalHours?: number | null,
): Estimate | null {
  if (prices.length === 0 || quantity < 1 || !Number.isInteger(quantity)) return null;
  const requestedMs = end.getTime() - start.getTime();
  if (requestedMs <= 0) return null;
  const billableMs = Math.max(requestedMs, (minRentalHours ?? 0) * DURATION.hour);

  const priceByUnit = new Map(prices.map((p) => [p.unit, p.amountCents]));
  const offered = ORDER.filter((u) => priceByUnit.has(u));

  let best: { lines: EstimateLine[]; perUnit: number } | null = null;
  for (const combo of combinations(offered)) {
    let remaining = billableMs;
    const lines: EstimateLine[] = [];
    combo.forEach((unit, idx) => {
      const size = DURATION[unit];
      const isLast = idx === combo.length - 1;
      const count = isLast ? Math.ceil(remaining / size) : Math.floor(remaining / size);
      remaining -= count * size;
      if (count > 0) {
        const unitAmount = priceByUnit.get(unit)!;
        lines.push({ unit, count, unitAmountCents: unitAmount, amountCents: multiplyCents(unitAmount, count) });
      }
    });
    const perUnit = sumCents(lines.map((l) => l.amountCents));
    if (lines.length > 0 && (best === null || perUnit < best.perUnit)) best = { lines, perUnit };
  }
  if (!best) return null;
  return {
    lines: best.lines,
    perUnitCents: best.perUnit,
    quantity,
    totalCents: multiplyCents(best.perUnit, quantity),
    billableMs,
  };
}

/** "From" price displayed on product cards: prefer the daily price, then hourly, then weekly. */
export function displayPrice(prices: readonly UnitPrice[]): UnitPrice | null {
  for (const unit of ["day", "hour", "week"] as const) {
    const p = prices.find((x) => x.unit === unit);
    if (p) return p;
  }
  return null;
}

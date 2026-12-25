/**
 * Pure availability computation — mirrors the SQL function `jri_product_peak_allocation`.
 * Used for previews/calendars and unit-tested; the database trigger remains the authority.
 */
export type Allocation = { quantity: number; start: Date; end: Date };

export function peakAllocation(allocations: readonly Allocation[], start: Date, end: Date): number {
  const s = start.getTime();
  const e = end.getTime();
  const overlapping = allocations.filter((a) => a.start.getTime() < e && s < a.end.getTime());
  const points = new Set<number>([s]);
  for (const a of overlapping) if (a.start.getTime() > s) points.add(a.start.getTime());
  let peak = 0;
  for (const p of points) {
    let load = 0;
    for (const a of overlapping) if (a.start.getTime() <= p && a.end.getTime() > p) load += a.quantity;
    peak = Math.max(peak, load);
  }
  return peak;
}

export function availableQuantity(
  capacity: { totalQuantity: number; unavailableQuantity: number },
  allocations: readonly Allocation[],
  start: Date,
  end: Date,
): number {
  const rentable = capacity.totalQuantity - capacity.unavailableQuantity;
  return Math.max(0, rentable - peakAllocation(allocations, start, end));
}

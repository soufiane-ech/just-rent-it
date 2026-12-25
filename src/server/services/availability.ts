import "server-only";
import { and, asc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { validateRentalInterval } from "@/domain/time";
import type { BusinessContext } from "../auth/session";
import { db, type DbOrTx } from "../db";
import { availabilityBlocks, products, reservationItems, reservations, users } from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";

/** Units still rentable for [start, end): rentable capacity minus the peak allocation. */
export async function availableUnits(tx: DbOrTx, productId: string, start: Date, end: Date) {
  const rows = await tx.execute<{ capacity: number; peak: number }>(sql`
    SELECT (p.total_quantity - p.unavailable_quantity)::int AS capacity,
           jri_product_peak_allocation(p.id, ${start.toISOString()}::timestamptz, ${end.toISOString()}::timestamptz) AS peak
      FROM products p WHERE p.id = ${productId}
  `);
  const r = rows[0];
  if (!r) return null;
  return { capacity: Number(r.capacity), available: Math.max(0, Number(r.capacity) - Number(r.peak)) };
}

export type BlockInput = {
  productId: string;
  kind: "external_reservation" | "maintenance" | "blocked";
  quantity: number;
  startsAt: Date;
  endsAt: Date;
  note: string | null;
};

/**
 * Records an external reservation / maintenance / manual block. The database trigger rejects it
 * if it would exceed capacity given confirmed reservations (no silent overbooking).
 */
export async function createBlock(ctx: BusinessContext, input: BlockInput) {
  if (!ctx.can.manageAvailability) throw new AppError("forbidden");
  const err = validateRentalInterval(input.startsAt, input.endsAt, { allowPast: true });
  if (err) throw new AppError("validation", { endsAt: err });
  const [p] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, input.productId), eq(products.businessId, ctx.business.id)));
  if (!p) throw new AppError("not_found");
  try {
    await db.insert(availabilityBlocks).values({ ...input, businessId: ctx.business.id, createdBy: ctx.viewer.id });
  } catch (e) {
    throw mapDatabaseError(e) ?? e;
  }
}

export async function cancelBlock(ctx: BusinessContext, blockId: string) {
  const res = await db
    .update(availabilityBlocks)
    .set({ cancelledAt: new Date() })
    .where(and(eq(availabilityBlocks.id, blockId), eq(availabilityBlocks.businessId, ctx.business.id), isNull(availabilityBlocks.cancelledAt)))
    .returning({ id: availabilityBlocks.id });
  if (res.length === 0) throw new AppError("not_found");
}

export type CalendarEntry =
  | {
      kind: "reservation";
      id: string;
      reservationId: string;
      reference: string;
      productId: string;
      productTitle: string;
      quantity: number;
      start: Date;
      end: Date;
      status: string;
      customerName: string | null;
    }
  | {
      kind: "block";
      id: string;
      blockKind: "external_reservation" | "maintenance" | "blocked";
      productId: string;
      productTitle: string;
      quantity: number;
      start: Date;
      end: Date;
      note: string | null;
    };

/** Calendar entries of the caller's business overlapping [from, to). */
export async function listCalendar(ctx: BusinessContext, from: Date, to: Date, productId?: string): Promise<CalendarEntry[]> {
  const [items, blocks] = await Promise.all([
    db
      .select({
        id: reservationItems.id,
        reservationId: reservations.id,
        reference: reservations.reference,
        productId: reservationItems.productId,
        productTitle: reservationItems.productTitleSnapshot,
        quantity: reservationItems.quantity,
        start: reservationItems.startsAt,
        end: reservationItems.endsAt,
        status: reservations.status,
        customerName: users.name,
      })
      .from(reservationItems)
      .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
      .leftJoin(users, eq(users.id, reservations.customerId))
      .where(
        and(
          eq(reservationItems.businessId, ctx.business.id),
          lt(reservationItems.startsAt, to),
          gt(reservationItems.endsAt, from),
          sql`${reservations.status} <> 'cancelled'`,
          productId ? eq(reservationItems.productId, productId) : undefined,
        ),
      )
      .orderBy(asc(reservationItems.startsAt)),
    db
      .select({
        id: availabilityBlocks.id,
        blockKind: availabilityBlocks.kind,
        productId: availabilityBlocks.productId,
        productTitle: products.title,
        quantity: availabilityBlocks.quantity,
        start: availabilityBlocks.startsAt,
        end: availabilityBlocks.endsAt,
        note: availabilityBlocks.note,
      })
      .from(availabilityBlocks)
      .innerJoin(products, eq(products.id, availabilityBlocks.productId))
      .where(
        and(
          eq(availabilityBlocks.businessId, ctx.business.id),
          isNull(availabilityBlocks.cancelledAt),
          lt(availabilityBlocks.startsAt, to),
          gt(availabilityBlocks.endsAt, from),
          productId ? eq(availabilityBlocks.productId, productId) : undefined,
        ),
      )
      .orderBy(asc(availabilityBlocks.startsAt)),
  ]);
  return [
    ...items.map((i) => ({ kind: "reservation" as const, ...i })),
    ...blocks.map((b) => ({ kind: "block" as const, ...b })),
  ].sort((a, b) => a.start.getTime() - b.start.getTime());
}

/**
 * Availability grid for the business calendar: for each non-archived product and each local day
 * starting at `fromLocalDate` (YYYY-MM-DD, Africa/Casablanca), the units still available during
 * that whole day (capacity − peak allocation of the day).
 */
export async function availabilityGrid(ctx: BusinessContext, fromLocalDate: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromLocalDate)) throw new AppError("validation");
  const n = Math.max(1, Math.min(31, days));
  return db.execute<{ product_id: string; title: string; day: string; capacity: number; available: number }>(sql`
    SELECT p.id AS product_id, p.title, to_char(d, 'YYYY-MM-DD') AS day,
           (p.total_quantity - p.unavailable_quantity)::int AS capacity,
           GREATEST(0, p.total_quantity - p.unavailable_quantity
             - jri_product_peak_allocation(p.id, d AT TIME ZONE 'Africa/Casablanca', (d + interval '1 day') AT TIME ZONE 'Africa/Casablanca'))::int AS available
      FROM products p
     CROSS JOIN generate_series(${fromLocalDate}::timestamp, ${fromLocalDate}::timestamp + make_interval(days => ${n - 1}), interval '1 day') AS d
     WHERE p.business_id = ${ctx.business.id} AND p.status <> 'archived'
     ORDER BY p.title, p.id, d`);
}

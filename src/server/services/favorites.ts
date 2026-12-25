import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Viewer } from "../auth/session";
import { db } from "../db";
import { businesses, cities, favorites, products } from "../db/schema";
import { AppError } from "../errors";
import { track } from "./analytics";
import { cardColumns } from "./products";

export async function toggleFavorite(viewer: Viewer, productId: string): Promise<boolean> {
  const [existing] = await db
    .select({ p: favorites.productId })
    .from(favorites)
    .where(and(eq(favorites.userId, viewer.id), eq(favorites.productId, productId)));
  if (existing) {
    await db.delete(favorites).where(and(eq(favorites.userId, viewer.id), eq(favorites.productId, productId)));
    return false;
  }
  const [p] = await db
    .select({ id: products.id, businessId: products.businessId })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(and(eq(products.id, productId), eq(products.status, "published"), eq(businesses.status, "approved")));
  if (!p) throw new AppError("not_found");
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(favorites).where(eq(favorites.userId, viewer.id));
  if ((count?.n ?? 0) >= 500) throw new AppError("rate_limited");
  await db.insert(favorites).values({ userId: viewer.id, productId }).onConflictDoNothing();
  await track({ type: "favorite_add", productId, businessId: p.businessId, userId: viewer.id });
  return true;
}

export async function favoriteIdsAmong(viewer: Viewer | null, productIds: string[]): Promise<Set<string>> {
  if (!viewer || productIds.length === 0) return new Set();
  const rows = await db
    .select({ id: favorites.productId })
    .from(favorites)
    .where(and(eq(favorites.userId, viewer.id), inArray(favorites.productId, productIds)));
  return new Set(rows.map((r) => r.id));
}

/** Favorites include listings that became unavailable (archived / suspended), flagged as such. */
export async function listFavorites(viewer: Viewer) {
  return db
    .select({
      ...cardColumns,
      isAvailable: sql<boolean>`${products.status} = 'published' AND ${businesses.status} = 'approved'`,
    })
    .from(favorites)
    .innerJoin(products, eq(products.id, favorites.productId))
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(eq(favorites.userId, viewer.id))
    .orderBy(desc(favorites.createdAt));
}

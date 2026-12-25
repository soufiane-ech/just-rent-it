import "server-only";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { cache } from "react";
import type { AttributeDefinition } from "@/domain/attributes";
import { audit } from "../audit";
import { db } from "../db";
import { type AttributeOption, categories, categoryAttributes, cities, products } from "../db/schema";
import { AppError } from "../errors";

export type Category = typeof categories.$inferSelect;
export type City = typeof cities.$inferSelect;
export type CategoryAttribute = typeof categoryAttributes.$inferSelect;

export const listActiveCities = cache(async () =>
  db.select().from(cities).where(eq(cities.isActive, true)).orderBy(asc(cities.sortOrder), asc(cities.nameFr)),
);

export const listActiveCategories = cache(async () =>
  db
    .select()
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.nameFr)),
);

export type CategoryNode = Category & { children: Category[] };

/** Two-level tree of active categories (children of inactive parents are hidden). */
export const getCategoryTree = cache(async (): Promise<CategoryNode[]> => {
  const all = await listActiveCategories();
  const roots = all.filter((c) => !c.parentId);
  return roots.map((r) => ({ ...r, children: all.filter((c) => c.parentId === r.id) }));
});

export const getCategoryBySlug = cache(async (slug: string) => {
  const [c] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.slug, slug), eq(categories.isActive, true)))
    .limit(1);
  return c ?? null;
});

export const getCityBySlug = cache(async (slug: string) => {
  const [c] = await db
    .select()
    .from(cities)
    .where(and(eq(cities.slug, slug), eq(cities.isActive, true)))
    .limit(1);
  return c ?? null;
});

/** IDs of a category and its direct children (for "category includes subcategories" filters). */
export async function categoryWithChildrenIds(categoryId: string): Promise<string[]> {
  const rows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.isActive, true), or(eq(categories.id, categoryId), eq(categories.parentId, categoryId))));
  return rows.map((r) => r.id);
}

/** Attribute definitions applicable to a category: its own + its parent's. */
export async function attributesForCategory(categoryId: string): Promise<CategoryAttribute[]> {
  const [cat] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!cat) return [];
  const ids = [cat.id, ...(cat.parentId ? [cat.parentId] : [])];
  return db
    .select()
    .from(categoryAttributes)
    .where(and(inArray(categoryAttributes.categoryId, ids), eq(categoryAttributes.isActive, true)))
    .orderBy(asc(categoryAttributes.sortOrder));
}

export function toDefinitions(attrs: CategoryAttribute[]): AttributeDefinition[] {
  return attrs.map((a) => ({ key: a.key, type: a.type, isRequired: a.isRequired, options: a.options }));
}

// --- Admin ---------------------------------------------------------------------

export async function adminListCategories() {
  return db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.nameFr));
}

export async function adminListAttributes(categoryId: string) {
  return db
    .select()
    .from(categoryAttributes)
    .where(eq(categoryAttributes.categoryId, categoryId))
    .orderBy(asc(categoryAttributes.sortOrder));
}

export async function adminListCities() {
  return db.select().from(cities).orderBy(asc(cities.sortOrder), asc(cities.nameFr));
}

type CategoryInput = {
  id?: string;
  parentId: string | null;
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionAr: string | null;
  descriptionEn: string | null;
  icon: string;
  sortOrder: number;
  isActive: boolean;
};

export async function adminSaveCategory(adminId: string, input: CategoryInput) {
  return db.transaction(async (tx) => {
    if (input.parentId) {
      const [parent] = await tx.select().from(categories).where(eq(categories.id, input.parentId)).limit(1);
      // Hierarchy is limited to two levels (category → subcategory).
      if (!parent || parent.parentId || parent.id === input.id) throw new AppError("validation", { parentId: "invalid" });
      if (input.id) {
        const [child] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.parentId, input.id)).limit(1);
        if (child) throw new AppError("validation", { parentId: "has_children" });
      }
    }
    const values = { ...input, updatedAt: new Date() };
    let id = input.id;
    if (id) {
      const res = await tx.update(categories).set(values).where(eq(categories.id, id)).returning({ id: categories.id });
      if (res.length === 0) throw new AppError("not_found");
    } else {
      const { id: _ignored, ...insert } = values;
      void _ignored;
      const [row] = await tx.insert(categories).values(insert).returning({ id: categories.id });
      id = row!.id;
    }
    await audit(
      { actorId: adminId, actorRole: "admin", action: input.id ? "category.update" : "category.create", targetType: "category", targetId: id, changes: { slug: input.slug, isActive: input.isActive, parentId: input.parentId } },
      tx,
    );
    return id;
  });
}

export function parseAttributeOptions(raw: string | undefined): AttributeOption[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((line) => {
      const [value, labelFr, labelAr, labelEn] = line.split("|").map((s) => s.trim());
      if (!value || !/^[a-z0-9_-]{1,40}$/.test(value)) throw new AppError("validation", { options: "options_format" });
      return { value, labelFr: labelFr || value, labelAr: labelAr || labelFr || value, labelEn: labelEn || labelFr || value };
    });
}

export async function adminSaveAttribute(
  adminId: string,
  input: Omit<typeof categoryAttributes.$inferInsert, "options" | "createdAt"> & { options: AttributeOption[] },
) {
  if (input.type === "select" && input.options.length === 0) throw new AppError("validation", { options: "required" });
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const res = await tx
        .update(categoryAttributes)
        .set({ ...input, options: input.type === "select" ? input.options : [] })
        .where(eq(categoryAttributes.id, id))
        .returning({ id: categoryAttributes.id });
      if (res.length === 0) throw new AppError("not_found");
    } else {
      const { id: _ignored, ...insert } = input;
      void _ignored;
      const [row] = await tx
        .insert(categoryAttributes)
        .values({ ...insert, options: input.type === "select" ? input.options : [] })
        .returning({ id: categoryAttributes.id });
      id = row!.id;
    }
    await audit(
      { actorId: adminId, actorRole: "admin", action: input.id ? "attribute.update" : "attribute.create", targetType: "category_attribute", targetId: id, changes: { key: input.key, type: input.type, categoryId: input.categoryId } },
      tx,
    );
    return id;
  });
}

export async function adminSaveCity(
  adminId: string,
  input: { id?: string; slug: string; nameFr: string; nameAr: string; nameEn: string; region: string | null; sortOrder: number; isActive: boolean },
) {
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const res = await tx.update(cities).set({ ...input, updatedAt: new Date() }).where(eq(cities.id, id)).returning({ id: cities.id });
      if (res.length === 0) throw new AppError("not_found");
    } else {
      const { id: _ignored, ...insert } = input;
      void _ignored;
      const [row] = await tx.insert(cities).values(insert).returning({ id: cities.id });
      id = row!.id;
    }
    await audit(
      { actorId: adminId, actorRole: "admin", action: input.id ? "city.update" : "city.create", targetType: "city", targetId: id, changes: { slug: input.slug, isActive: input.isActive } },
      tx,
    );
    return id;
  });
}

/** Category usage counts for the admin tree (published products). */
export async function categoryProductCounts() {
  const rows = await db
    .select({ categoryId: products.categoryId, n: sql<number>`count(*)::int` })
    .from(products)
    .where(eq(products.status, "published"))
    .groupBy(products.categoryId);
  return new Map(rows.map((r) => [r.categoryId, r.n]));
}

export async function rootCategories() {
  return db.select().from(categories).where(isNull(categories.parentId)).orderBy(asc(categories.sortOrder));
}

/**
 * Active categories that have at least one public listing (directly or through a subcategory).
 * Used by the sitemap so that empty category pages are never submitted to search engines.
 */
export async function listIndexableCategorySlugs() {
  const rows = await db.execute<{ slug: string }>(sql`
    SELECT DISTINCT c.slug
      FROM categories c
     WHERE c.is_active
       AND EXISTS (
         SELECT 1
           FROM products p
           JOIN businesses b ON b.id = p.business_id AND b.status = 'approved'
           JOIN categories pc ON pc.id = p.category_id
          WHERE p.status = 'published' AND (pc.id = c.id OR pc.parent_id = c.id)
       )
  `);
  return [...rows].map((r) => r.slug);
}

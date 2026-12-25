import "server-only";
import { and, asc, desc, eq, gt, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { cache } from "react";
import { validateAttributes } from "@/domain/attributes";
import { displayPrice, type UnitPrice } from "@/domain/pricing";
import { productMachine, type ProductStatus } from "@/domain/state-machines";
import { escapeLike, normalizeText, slugify } from "@/lib/normalize";
import { audit } from "../audit";
import type { BusinessContext, Viewer } from "../auth/session";
import { db, type DbOrTx, type Tx } from "../db";
import {
  businesses,
  businessMembers,
  categories,
  cities,
  productImages,
  productPrices,
  products,
  reservationItems,
  rentalRequests,
} from "../db/schema";
import { AppError, mapDatabaseError } from "../errors";
import { slugSuffix } from "../references";
import { deleteStoredImage, processAndStoreImage } from "../storage/images";
import { attributesForCategory, toDefinitions } from "./catalog";
import { kickEmailOutbox, notify } from "./notifications";

export const MAX_IMAGES_PER_PRODUCT = 10;

// --- Derived columns ------------------------------------------------------------------

/** Rebuilds the normalised multilingual search document of a product. */
export async function refreshSearchText(tx: DbOrTx, productId: string) {
  await tx.execute(sql`
    UPDATE products p SET search_text = left(concat_ws(' ',
        p.title, p.title,
        c.name_fr, c.name_ar, c.name_en,
        pc.name_fr, pc.name_ar, pc.name_en,
        ci.name_fr, ci.name_ar, ci.name_en,
        b.name,
        (SELECT string_agg(value, ' ') FROM jsonb_each_text(p.attributes)),
        left(p.description, 1500)
      ), 6000)
      FROM categories c
      LEFT JOIN categories pc ON pc.id = c.parent_id,
           cities ci, businesses b
     WHERE p.id = ${productId} AND c.id = p.category_id AND ci.id = p.city_id AND b.id = p.business_id
  `);
  // Normalisation (accents, Arabic letter forms) is applied in application code so that indexing
  // and querying use exactly the same function.
  const [row] = await tx.select({ text: products.searchText }).from(products).where(eq(products.id, productId));
  if (row) await tx.update(products).set({ searchText: normalizeText(row.text) }).where(eq(products.id, productId));
}

export async function refreshSearchTextForBusiness(tx: DbOrTx, businessId: string) {
  const rows = await tx.select({ id: products.id }).from(products).where(eq(products.businessId, businessId));
  for (const r of rows) await refreshSearchText(tx, r.id);
}

async function setPrices(tx: Tx, productId: string, prices: UnitPrice[]) {
  await tx.delete(productPrices).where(eq(productPrices.productId, productId));
  if (prices.length) await tx.insert(productPrices).values(prices.map((p) => ({ productId, ...p })));
  const shown = displayPrice(prices);
  await tx
    .update(products)
    .set({ displayPriceCents: shown?.amountCents ?? null, displayPriceUnit: shown?.unit ?? null })
    .where(eq(products.id, productId));
}

// --- Professional: listings -----------------------------------------------------------

export type ProductInput = {
  title: string;
  description: string;
  categoryId: string;
  cityId: string;
  condition?: "new" | "like_new" | "good" | "fair";
  pricingMode: "priced" | "quote";
  priceHour: number | null;
  priceDay: number | null;
  priceWeek: number | null;
  totalQuantity: number;
  unavailableQuantity: number;
  minRentalHours: number | null;
  deposit: number | null;
  rentalConditions: string | null;
  pickupAvailable: boolean;
  deliveryAvailable: boolean;
  deliveryInfo: string | null;
};

async function validateRefs(input: ProductInput, rawAttributes: Record<string, string>) {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.id, input.categoryId), eq(categories.isActive, true)));
  if (!cat) throw new AppError("validation", { categoryId: "invalid" });
  const [city] = await db.select({ id: cities.id }).from(cities).where(and(eq(cities.id, input.cityId), eq(cities.isActive, true)));
  if (!city) throw new AppError("validation", { cityId: "invalid" });
  const defs = toDefinitions(await attributesForCategory(input.categoryId));
  const { values, errors } = validateAttributes(defs, rawAttributes);
  if (Object.keys(errors).length) {
    throw new AppError("validation", Object.fromEntries(Object.entries(errors).map(([k, v]) => [`attr_${k}`, v])));
  }
  return values;
}

function pricesOf(input: ProductInput): UnitPrice[] {
  if (input.pricingMode === "quote") return [];
  const out: UnitPrice[] = [];
  if (input.priceHour) out.push({ unit: "hour", amountCents: input.priceHour });
  if (input.priceDay) out.push({ unit: "day", amountCents: input.priceDay });
  if (input.priceWeek) out.push({ unit: "week", amountCents: input.priceWeek });
  return out;
}

function productColumns(input: ProductInput) {
  return {
    title: input.title,
    description: input.description,
    categoryId: input.categoryId,
    cityId: input.cityId,
    condition: input.condition ?? null,
    pricingMode: input.pricingMode,
    totalQuantity: input.totalQuantity,
    unavailableQuantity: input.unavailableQuantity,
    minRentalHours: input.minRentalHours,
    depositAmountCents: input.deposit,
    rentalConditions: input.rentalConditions,
    pickupAvailable: input.pickupAvailable,
    deliveryAvailable: input.deliveryAvailable,
    deliveryInfo: input.deliveryInfo,
  };
}

export async function createProduct(ctx: BusinessContext, input: ProductInput, rawAttributes: Record<string, string>) {
  if (!ctx.can.manageDraftProducts) throw new AppError("forbidden");
  const attributes = await validateRefs(input, rawAttributes);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(products)
      .values({
        ...productColumns(input),
        attributes,
        businessId: ctx.business.id,
        slug: `${slugify(input.title, "location")}-${slugSuffix()}`,
        status: "draft",
      })
      .returning({ id: products.id });
    await setPrices(tx, row!.id, pricesOf(input));
    await refreshSearchText(tx, row!.id);
    return row!.id;
  });
}

/** Loads a product ONLY if it belongs to the caller's business (tenant isolation). */
async function ownProductForUpdate(tx: Tx, ctx: BusinessContext, productId: string) {
  const [p] = await tx
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.businessId, ctx.business.id)))
    .for("update");
  if (!p) throw new AppError("not_found");
  return p;
}

export async function updateProduct(
  ctx: BusinessContext,
  productId: string,
  input: ProductInput,
  rawAttributes: Record<string, string>,
) {
  const attributes = await validateRefs(input, rawAttributes);
  try {
    await db.transaction(async (tx) => {
      const p = await ownProductForUpdate(tx, ctx, productId);
      if (p.status === "archived") throw new AppError("invalid_transition");
      const editingDraft = p.status === "draft" || p.status === "rejected";
      if (editingDraft ? !ctx.can.manageDraftProducts : !ctx.can.publishProducts) throw new AppError("forbidden");
      await tx
        .update(products)
        .set({ ...productColumns(input), attributes, updatedAt: new Date() })
        .where(eq(products.id, productId));
      await setPrices(tx, productId, pricesOf(input));
      await refreshSearchText(tx, productId);
    });
  } catch (err) {
    throw mapDatabaseError(err) ?? err;
  }
}

export async function transitionProduct(ctx: BusinessContext, productId: string, to: ProductStatus) {
  await db.transaction(async (tx) => {
    const p = await ownProductForUpdate(tx, ctx, productId);
    const from = p.status as ProductStatus;
    productMachine.assert(from, to, "business");
    if (to === "pending_review") {
      if (!ctx.can.submitProducts) throw new AppError("business_not_approved");
      const [img] = await tx.select({ id: productImages.id }).from(productImages).where(eq(productImages.productId, productId)).limit(1);
      if (!img) throw new AppError("validation", { images: "image_required" });
    }
    if (to === "published") {
      // Republishing without review is allowed only for previously approved listings.
      if (!ctx.can.publishProducts) throw new AppError("business_not_approved");
      if (!p.approvedAt) throw new AppError("invalid_transition");
    }
    if (to === "archived") {
      const [future] = await tx
        .select({ id: reservationItems.id })
        .from(reservationItems)
        .where(and(eq(reservationItems.productId, productId), eq(reservationItems.allocatesStock, true), gt(reservationItems.endsAt, new Date())))
        .limit(1);
      const [openReq] = await tx
        .select({ id: rentalRequests.id })
        .from(rentalRequests)
        .where(and(eq(rentalRequests.productId, productId), inArray(rentalRequests.status, ["pending", "info_requested", "quoted"])))
        .limit(1);
      if (future || openReq) throw new AppError("active_reservations");
    }
    const now = new Date();
    await tx
      .update(products)
      .set({
        status: to,
        updatedAt: now,
        ...(to === "published" ? { publishedAt: now } : {}),
        ...(to === "archived" ? { archivedAt: now } : {}),
        ...(from === "archived" ? { archivedAt: null } : {}),
      })
      .where(and(eq(products.id, productId), eq(products.status, from)));
  });
}

export async function addProductImage(ctx: BusinessContext, productId: string, file: File, altText: string | null) {
  if (!ctx.can.manageDraftProducts) throw new AppError("forbidden");
  const [p] = await db.select({ id: products.id, status: products.status }).from(products).where(and(eq(products.id, productId), eq(products.businessId, ctx.business.id)));
  if (!p || p.status === "archived") throw new AppError("not_found");
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(productImages).where(eq(productImages.productId, productId));
  if ((count?.n ?? 0) >= MAX_IMAGES_PER_PRODUCT) throw new AppError("too_many_files");
  const stored = await processAndStoreImage(file, "product", `products/${productId}`);
  await db.insert(productImages).values({
    productId,
    storageKey: stored.key,
    width: stored.width,
    height: stored.height,
    sortOrder: (count?.n ?? 0),
    altText: altText?.slice(0, 200) ?? null,
  });
}

export async function deleteProductImage(ctx: BusinessContext, imageId: string) {
  const [img] = await db
    .select({ id: productImages.id, key: productImages.storageKey })
    .from(productImages)
    .innerJoin(products, eq(products.id, productImages.productId))
    .where(and(eq(productImages.id, imageId), eq(products.businessId, ctx.business.id)));
  if (!img) throw new AppError("not_found");
  await db.delete(productImages).where(eq(productImages.id, imageId));
  await deleteStoredImage(img.key, "product").catch(() => {});
}

export async function moveProductImage(ctx: BusinessContext, imageId: string, direction: "up" | "down") {
  await db.transaction(async (tx) => {
    const [img] = await tx
      .select({ id: productImages.id, productId: productImages.productId })
      .from(productImages)
      .innerJoin(products, eq(products.id, productImages.productId))
      .where(and(eq(productImages.id, imageId), eq(products.businessId, ctx.business.id)));
    if (!img) throw new AppError("not_found");
    const all = await tx
      .select({ id: productImages.id })
      .from(productImages)
      .where(eq(productImages.productId, img.productId))
      .orderBy(asc(productImages.sortOrder), asc(productImages.createdAt))
      .for("update");
    const idx = all.findIndex((i) => i.id === imageId);
    const swap = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || swap < 0 || swap >= all.length) return;
    [all[idx], all[swap]] = [all[swap]!, all[idx]!];
    for (let i = 0; i < all.length; i++) await tx.update(productImages).set({ sortOrder: i }).where(eq(productImages.id, all[i]!.id));
  });
}

export async function listBusinessProducts(ctx: BusinessContext, status?: ProductStatus) {
  return db
    .select({
      id: products.id,
      title: products.title,
      slug: products.slug,
      status: products.status,
      totalQuantity: products.totalQuantity,
      unavailableQuantity: products.unavailableQuantity,
      displayPriceCents: products.displayPriceCents,
      displayPriceUnit: products.displayPriceUnit,
      pricingMode: products.pricingMode,
      updatedAt: products.updatedAt,
      moderationNote: products.moderationNote,
      imageKey: sql<string | null>`(select storage_key from product_images i where i.product_id = ${products.id} order by sort_order, created_at limit 1)`,
    })
    .from(products)
    .where(and(eq(products.businessId, ctx.business.id), status ? eq(products.status, status) : ne(products.status, "archived")))
    .orderBy(desc(products.updatedAt));
}

export async function getBusinessProduct(ctx: BusinessContext, productId: string) {
  const [p] = await db.select().from(products).where(and(eq(products.id, productId), eq(products.businessId, ctx.business.id)));
  if (!p) return null;
  const [prices, images] = await Promise.all([
    db.select().from(productPrices).where(eq(productPrices.productId, productId)),
    db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder), asc(productImages.createdAt)),
  ]);
  return { product: p, prices, images };
}

// --- Administration -----------------------------------------------------------------

export async function adminListProducts(opts: { status?: ProductStatus; q?: string; page: number }) {
  const pageSize = 25;
  const rows = await db
    .select({
      id: products.id,
      title: products.title,
      slug: products.slug,
      status: products.status,
      updatedAt: products.updatedAt,
      businessName: businesses.name,
      businessId: businesses.id,
      imageKey: sql<string | null>`(select storage_key from product_images i where i.product_id = ${products.id} order by sort_order limit 1)`,
    })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(
      and(
        opts.status ? eq(products.status, opts.status) : ne(products.status, "archived"),
        opts.q ? or(ilike(products.title, `%${escapeLike(opts.q)}%`), ilike(businesses.name, `%${escapeLike(opts.q)}%`)) : undefined,
      ),
    )
    .orderBy(opts.status === "pending_review" ? asc(products.updatedAt) : desc(products.updatedAt))
    .limit(pageSize + 1)
    .offset((opts.page - 1) * pageSize);
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export async function adminGetProduct(productId: string) {
  const [row] = await db
    .select({ product: products, business: businesses, category: categories, city: cities })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(eq(products.id, productId));
  if (!row) return null;
  const [prices, images] = await Promise.all([
    db.select().from(productPrices).where(eq(productPrices.productId, productId)),
    db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)),
  ]);
  return { ...row, prices, images };
}

export async function adminModerateProduct(admin: Viewer, productId: string, to: "published" | "rejected" | "unpublished", note: string | null) {
  if (to !== "published" && !note) throw new AppError("validation", { note: "required" });
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(products).where(eq(products.id, productId)).for("update");
    if (!p) throw new AppError("not_found");
    productMachine.assert(p.status as ProductStatus, to, "admin");
    const [b] = await tx.select({ status: businesses.status }).from(businesses).where(eq(businesses.id, p.businessId));
    if (to === "published" && b?.status !== "approved") throw new AppError("business_not_approved");
    const now = new Date();
    await tx
      .update(products)
      .set({
        status: to,
        moderationNote: note,
        updatedAt: now,
        ...(to === "published" ? { approvedAt: now, publishedAt: now } : {}),
      })
      .where(eq(products.id, productId));
    await audit(
      { actorId: admin.id, actorRole: "admin", action: `product.${to}`, targetType: "product", targetId: productId, changes: { from: p.status, to }, reason: note },
      tx,
    );
    const members = await tx.select({ userId: businessMembers.userId }).from(businessMembers).where(eq(businessMembers.businessId, p.businessId));
    await notify(tx, {
      userIds: members.map((m) => m.userId),
      type: to === "published" ? "product_approved" : to === "rejected" ? "product_rejected" : "product_unpublished",
      href: `/pro/products/${productId}`,
      payload: { productTitle: p.title },
      email: to === "published" ? undefined : "productRejected",
      dedupeKey: `product-${to}:${productId}:${now.getTime()}`,
    });
  });
  kickEmailOutbox();
}

// --- Public ---------------------------------------------------------------------------

/** Public visibility rule, used by every public query: published listing of an approved business. */
export const publicProductFilter = and(eq(products.status, "published"), eq(businesses.status, "approved"));

export const cardColumns = {
  id: products.id,
  slug: products.slug,
  title: products.title,
  pricingMode: products.pricingMode,
  displayPriceCents: products.displayPriceCents,
  displayPriceUnit: products.displayPriceUnit,
  ratingAvg: products.ratingAvg,
  ratingCount: products.ratingCount,
  businessName: businesses.name,
  businessSlug: businesses.slug,
  businessVerified: sql<boolean>`${businesses.verifiedAt} is not null`,
  cityNameFr: cities.nameFr,
  cityNameAr: cities.nameAr,
  cityNameEn: cities.nameEn,
  imageKey: sql<string | null>`(select storage_key from product_images i where i.product_id = ${products.id} order by sort_order, created_at limit 1)`,
  imageAlt: sql<string | null>`(select alt_text from product_images i where i.product_id = ${products.id} order by sort_order, created_at limit 1)`,
};

export type ProductCardData = {
  id: string;
  slug: string;
  title: string;
  pricingMode: "priced" | "quote";
  displayPriceCents: number | null;
  displayPriceUnit: "hour" | "day" | "week" | null;
  ratingAvg: string | null;
  ratingCount: number;
  businessName: string;
  businessSlug: string;
  businessVerified: boolean;
  cityNameFr: string;
  cityNameAr: string;
  cityNameEn: string;
  imageKey: string | null;
  imageAlt: string | null;
};

export async function listLatestProducts(limit = 12): Promise<ProductCardData[]> {
  return db
    .select(cardColumns)
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(publicProductFilter)
    .orderBy(desc(products.publishedAt))
    .limit(limit);
}

export async function listBusinessPublicProducts(businessId: string, limit = 60): Promise<ProductCardData[]> {
  return db
    .select(cardColumns)
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(and(publicProductFilter, eq(products.businessId, businessId)))
    .orderBy(desc(products.publishedAt))
    .limit(limit);
}

export const getPublicProductBySlug = cache(async (slug: string) => {
  const [row] = await db
    .select({ product: products, business: businesses, category: categories, city: cities })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(and(eq(products.slug, slug), publicProductFilter))
    .limit(1);
  if (!row) return null;
  const [prices, images, attributeDefs, parent] = await Promise.all([
    db.select().from(productPrices).where(eq(productPrices.productId, row.product.id)),
    db.select().from(productImages).where(eq(productImages.productId, row.product.id)).orderBy(asc(productImages.sortOrder), asc(productImages.createdAt)),
    attributesForCategory(row.category.id),
    row.category.parentId
      ? db.select().from(categories).where(eq(categories.id, row.category.parentId)).then((r) => r[0] ?? null)
      : Promise.resolve(null),
  ]);
  const {
    contactPersonName: _a,
    professionalEmail: _b,
    professionalPhone: _c,
    registrationNumber: _d,
    reviewNote: _e,
    ...business
  } = row.business;
  void [_a, _b, _c, _d, _e];
  const { searchText: _s, moderationNote: _m, ...product } = row.product;
  void [_s, _m];
  return { product, business, category: row.category, parentCategory: parent, city: row.city, prices, images, attributeDefs };
});

export async function listRelatedProducts(productId: string, categoryId: string, cityId: string, limit = 8) {
  return db
    .select(cardColumns)
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(and(publicProductFilter, eq(products.categoryId, categoryId), ne(products.id, productId)))
    .orderBy(desc(sql`${products.cityId} = ${cityId}`), desc(products.publishedAt))
    .limit(limit);
}

export async function listPublishedProductSlugs() {
  return db
    .select({ slug: products.slug, updatedAt: products.updatedAt })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(publicProductFilter);
}

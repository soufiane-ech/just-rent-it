/**
 * Integration-test fixtures. They write directly to the TEST database through the
 * application's own (non-owner, RLS-subject) role, except `resetDatabase` which uses the owner.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { businessCapabilities } from "@/domain/permissions";
import type { BusinessContext, Viewer } from "@/server/auth/session";
import { db } from "@/server/db";
import {
  businesses,
  businessMembers,
  categories,
  cities,
  productImages,
  productPrices,
  products,
  subscriptionPlans,
  users,
} from "@/server/db/schema";

export async function resetDatabase() {
  const owner = postgres(process.env.DATABASE_MIGRATION_URL!, { max: 1, onnotice: () => {} });
  try {
    await owner.unsafe(`
      ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_truncate;
      TRUNCATE TABLE
        audit_logs, analytics_events, rate_limits, auth_rate_limits, notifications, user_preferences,
        reports, messages, conversation_participants, conversations, reviews, reservation_items,
        reservations, quote_items, quotes, rental_requests, favorites, availability_blocks,
        product_images, product_prices, products, verification_documents, business_status_events,
        business_categories, business_subscriptions, business_members, businesses, subscription_plans,
        category_attributes, categories, cities, two_factors, verifications, accounts, sessions, users
      CASCADE;
      ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_truncate;
    `);
  } finally {
    await owner.end();
  }
}

let counter = 0;

export async function createUser(opts: Partial<Viewer> = {}): Promise<Viewer> {
  counter++;
  const id = opts.id ?? `user_${randomUUID()}`;
  const v: Viewer = {
    id,
    name: opts.name ?? `Test User ${counter}`,
    email: opts.email ?? `user${counter}-${id.slice(-6)}@example.test`,
    role: opts.role ?? "user",
    accountType: opts.accountType ?? "customer",
    locale: "fr",
    phone: null,
    emailVerified: true,
    twoFactorEnabled: opts.twoFactorEnabled ?? false,
    image: null,
  };
  await db.insert(users).values({
    id: v.id,
    name: v.name,
    email: v.email,
    emailVerified: true,
    role: v.role,
    accountType: v.accountType,
    twoFactorEnabled: v.twoFactorEnabled,
  });
  return v;
}

export async function createReferenceData() {
  const [city] = await db
    .insert(cities)
    .values({ slug: `marrakech-${counter++}`, nameFr: "Marrakech", nameAr: "مراكش", nameEn: "Marrakesh" })
    .returning();
  const [category] = await db
    .insert(categories)
    .values({ slug: `evenementiel-${counter++}`, nameFr: "Événementiel", nameAr: "المناسبات", nameEn: "Events" })
    .returning();
  await db
    .insert(subscriptionPlans)
    .values({ code: `launch_${counter++}`, nameFr: "Lancement", nameAr: "الإطلاق", nameEn: "Launch", isDefault: true })
    .onConflictDoNothing();
  return { city: city!, category: category! };
}

export async function createBusiness(
  owner: Viewer,
  cityId: string,
  status: (typeof businesses.$inferInsert)["status"] = "approved",
): Promise<BusinessContext> {
  const [b] = await db
    .insert(businesses)
    .values({
      slug: `loueur-${randomUUID().slice(0, 8)}`,
      name: `Loueur ${counter++}`,
      status,
      cityId,
      description: "Location de matériel événementiel pour mariages et séminaires à Marrakech.",
      publicPhone: "+212600000000",
      professionalPhone: "+212600000000",
      approvedAt: status === "approved" ? new Date() : null,
    })
    .returning();
  await db.insert(businessMembers).values({ businessId: b!.id, userId: owner.id, role: "owner" });
  return { viewer: { ...owner, accountType: "professional" }, business: b!, memberRole: "owner", can: businessCapabilities(b!.status) };
}

export async function createProduct(
  ctx: BusinessContext,
  ref: { cityId: string; categoryId: string },
  opts: { totalQuantity?: number; dayPriceCents?: number; status?: "published" | "draft"; pricingMode?: "priced" | "quote" } = {},
) {
  const [p] = await db
    .insert(products)
    .values({
      businessId: ctx.business.id,
      categoryId: ref.categoryId,
      cityId: ref.cityId,
      slug: `produit-${randomUUID().slice(0, 8)}`,
      title: "Chaise Napoléon blanche",
      description: "Chaise événementielle en résine, idéale pour mariages.",
      status: opts.status ?? "published",
      pricingMode: opts.pricingMode ?? "priced",
      totalQuantity: opts.totalQuantity ?? 1,
      approvedAt: new Date(),
      publishedAt: new Date(),
      displayPriceCents: opts.pricingMode === "quote" ? null : (opts.dayPriceCents ?? 10000),
      displayPriceUnit: opts.pricingMode === "quote" ? null : "day",
    })
    .returning();
  if (opts.pricingMode !== "quote") {
    await db.insert(productPrices).values({ productId: p!.id, unit: "day", amountCents: opts.dayPriceCents ?? 10000 });
  }
  await db.insert(productImages).values({ productId: p!.id, storageKey: `products/${p!.id}/${randomUUID()}`, width: 1600, height: 1200 });
  return p!;
}

export const days = (n: number) => new Date(Date.now() + n * 86_400_000);

export function idem() {
  return randomUUID().replace(/-/g, "");
}

/** Captures the AppError code of a rejected promise. */
export async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "no_error";
  } catch (err) {
    return (err as { code?: string }).code ?? (err as Error).name ?? "unknown";
  }
}

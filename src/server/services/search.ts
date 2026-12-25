import "server-only";
import { and, asc, desc, eq, gte, inArray, sql, type SQL } from "drizzle-orm";
import { parseMadToCents } from "@/domain/money";
import { validateRentalInterval, zonedLocalToUtc } from "@/domain/time";
import { escapeLike, tokenizeQuery } from "@/lib/normalize";
import { db } from "../db";
import { businesses, cities, productPrices, products } from "../db/schema";
import { attributesForCategory, categoryWithChildrenIds, getCategoryBySlug, getCityBySlug } from "./catalog";
import { cardColumns, type ProductCardData, publicProductFilter } from "./products";

export const PAGE_SIZE = 24;
export const MAX_PAGE = 50;

export type SearchParams = Record<string, string | string[] | undefined>;

export type ParsedSearch = {
  q: string;
  category: string;
  city: string;
  unit: "" | "hour" | "day" | "week";
  minPrice: string;
  maxPrice: string;
  start: string;
  end: string;
  quantity: number;
  available: boolean;
  verified: boolean;
  rating: number;
  condition: string[];
  attrs: Record<string, string>;
  sort: "relevance" | "price_asc" | "price_desc" | "rating" | "newest";
  page: number;
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const SORTS = ["relevance", "price_asc", "price_desc", "rating", "newest"] as const;
const UNITS = ["hour", "day", "week"] as const;
const CONDITIONS = ["new", "like_new", "good", "fair"];

/** Parses (untrusted) URL search params into a bounded, typed search. Unknown values are ignored. */
export function parseSearchParams(params: SearchParams): ParsedSearch {
  const sort = first(params.sort);
  const unit = first(params.unit);
  const page = Math.min(MAX_PAGE, Math.max(1, Number.parseInt(first(params.page), 10) || 1));
  const rating = Math.min(5, Math.max(0, Number.parseInt(first(params.rating), 10) || 0));
  const quantity = Math.min(100000, Math.max(1, Number.parseInt(first(params.qty), 10) || 1));
  const attrs: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k.startsWith("a_") && /^a_[a-z][a-z0-9_]{0,39}$/.test(k)) {
      const value = first(v).slice(0, 60);
      if (value) attrs[k.slice(2)] = value;
    }
  }
  const conditionRaw = params.condition;
  const condition = (Array.isArray(conditionRaw) ? conditionRaw : conditionRaw ? conditionRaw.split(",") : []).filter((c) =>
    CONDITIONS.includes(c),
  );
  return {
    q: first(params.q).trim().slice(0, 100),
    category: first(params.category).slice(0, 60),
    city: first(params.city).slice(0, 60),
    unit: (UNITS as readonly string[]).includes(unit) ? (unit as ParsedSearch["unit"]) : "",
    minPrice: first(params.min).slice(0, 12),
    maxPrice: first(params.max).slice(0, 12),
    start: first(params.start).slice(0, 16),
    end: first(params.end).slice(0, 16),
    quantity,
    available: first(params.available) === "1",
    verified: first(params.verified) === "1",
    rating,
    condition,
    attrs,
    sort: (SORTS as readonly string[]).includes(sort) ? (sort as ParsedSearch["sort"]) : "relevance",
    page,
  };
}

export type SearchResult = {
  items: ProductCardData[];
  total: number;
  page: number;
  pageCount: number;
  categoryId: string | null;
  cityId: string | null;
  dateError: string | null;
  datesApplied: boolean;
};

export async function searchProducts(s: ParsedSearch): Promise<SearchResult> {
  const conditions: (SQL | undefined)[] = [publicProductFilter];

  const tokens = tokenizeQuery(s.q);
  for (const token of tokens) {
    conditions.push(sql`${products.searchText} ILIKE ${`%${escapeLike(token)}%`}`);
  }

  let categoryId: string | null = null;
  if (s.category) {
    const cat = await getCategoryBySlug(s.category);
    if (cat) {
      categoryId = cat.id;
      conditions.push(inArray(products.categoryId, await categoryWithChildrenIds(cat.id)));
      // Attribute filters are only accepted for attributes defined on the selected category.
      const defs = await attributesForCategory(cat.id);
      for (const [key, value] of Object.entries(s.attrs)) {
        const def = defs.find((d) => d.key === key && d.isFilterable);
        if (!def) continue;
        if (def.type === "boolean") {
          if (value === "1") conditions.push(sql`${products.attributes} @> ${JSON.stringify({ [key]: true })}::jsonb`);
        } else if (def.type === "select" && def.options.some((o) => o.value === value)) {
          conditions.push(sql`${products.attributes} @> ${JSON.stringify({ [key]: value })}::jsonb`);
        }
      }
    }
  }

  let cityId: string | null = null;
  if (s.city) {
    const city = await getCityBySlug(s.city);
    if (city) {
      cityId = city.id;
      conditions.push(eq(products.cityId, city.id));
    }
  }

  const min = s.minPrice ? parseMadToCents(s.minPrice) : null;
  const max = s.maxPrice ? parseMadToCents(s.maxPrice) : null;
  if (s.unit || min !== null || max !== null) {
    const priceConds: SQL[] = [sql`pp.product_id = ${products.id}`];
    if (s.unit) priceConds.push(sql`pp.unit = ${s.unit}`);
    if (min !== null) priceConds.push(sql`pp.amount_cents >= ${min}`);
    if (max !== null) priceConds.push(sql`pp.amount_cents <= ${max}`);
    conditions.push(sql`EXISTS (SELECT 1 FROM ${productPrices} pp WHERE ${sql.join(priceConds, sql` AND `)})`);
  }

  if (s.verified) conditions.push(sql`${businesses.verifiedAt} IS NOT NULL`);
  if (s.rating > 0) conditions.push(and(gte(products.ratingCount, 1), sql`${products.ratingAvg} >= ${s.rating}`));
  if (s.condition.length) conditions.push(inArray(products.condition, s.condition as ("new" | "like_new" | "good" | "fair")[]));

  // Availability: only when a valid interval is provided AND the user asked for it.
  let dateError: string | null = null;
  let datesApplied = false;
  if (s.start || s.end) {
    const start = zonedLocalToUtc(s.start);
    const end = zonedLocalToUtc(s.end);
    dateError = validateRentalInterval(start, end);
    if (!dateError && start && end && s.available) {
      datesApplied = true;
      conditions.push(
        sql`(${products.totalQuantity} - ${products.unavailableQuantity}
              - jri_product_peak_allocation(${products.id}, ${start.toISOString()}::timestamptz, ${end.toISOString()}::timestamptz)) >= ${s.quantity}`,
      );
    }
  }

  const where = and(...conditions);
  // Without keywords there is no relevance term: a bare constant in ORDER BY would be read by
  // PostgreSQL as a column position ("ORDER BY 0" -> 42P10), so the term is omitted entirely.
  const relevance: SQL[] = tokens.length
    ? [
        desc(
          sql`word_similarity(${tokens.join(" ")}, ${products.searchText}) + CASE WHEN ${products.searchText} ILIKE ${`${escapeLike(tokens[0]!)}%`} THEN 0.2 ELSE 0 END`,
        ),
      ]
    : [];
  const order =
    s.sort === "price_asc"
      ? [sql`${products.displayPriceCents} ASC NULLS LAST`, desc(products.publishedAt)]
      : s.sort === "price_desc"
        ? [sql`${products.displayPriceCents} DESC NULLS LAST`, desc(products.publishedAt)]
        : s.sort === "rating"
          ? [sql`${products.ratingAvg} DESC NULLS LAST`, desc(products.ratingCount), desc(products.publishedAt)]
          : s.sort === "newest"
            ? [desc(products.publishedAt)]
            : [...relevance, desc(sql`${businesses.verifiedAt} IS NOT NULL`), desc(products.publishedAt)];

  const [countRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(where);
  const total = countRow?.n ?? 0;
  const pageCount = Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE_SIZE)));
  const page = Math.min(s.page, pageCount);

  const items = await db
    .select(cardColumns)
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .innerJoin(cities, eq(cities.id, products.cityId))
    .where(where)
    .orderBy(...order, asc(products.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return { items, total, page, pageCount, categoryId, cityId, dateError, datesApplied };
}

/** Number of published products per category & city (used to decide landing page indexability). */
export async function countPublished(categoryIds: string[] | null, cityId: string | null) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(businesses, eq(businesses.id, products.businessId))
    .where(and(publicProductFilter, categoryIds ? inArray(products.categoryId, categoryIds) : undefined, cityId ? eq(products.cityId, cityId) : undefined));
  return row?.n ?? 0;
}

/** Category × city combinations with enough genuine content to deserve a landing page. */
export const LANDING_MIN_PRODUCTS = 3;
export async function landingCombinations() {
  return db.execute<{ category_slug: string; city_slug: string; n: number }>(sql`
    SELECT c.slug AS category_slug, ci.slug AS city_slug, count(*)::int AS n
      FROM products p
      JOIN businesses b ON b.id = p.business_id AND b.status = 'approved'
      JOIN categories c ON c.id = p.category_id
      JOIN cities ci ON ci.id = p.city_id
     WHERE p.status = 'published' AND c.is_active AND ci.is_active
     GROUP BY c.slug, ci.slug
    HAVING count(*) >= ${LANDING_MIN_PRODUCTS}
  `);
}

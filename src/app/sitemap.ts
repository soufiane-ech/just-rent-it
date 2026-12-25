import type { MetadataRoute } from "next";
import { defaultLocale, locales } from "@/i18n/config";
import { absoluteUrl } from "@/server/seo";
import { listApprovedBusinessSlugs } from "@/server/services/businesses";
import { listIndexableCategorySlugs } from "@/server/services/catalog";
import { listPublishedProductSlugs } from "@/server/services/products";
import { landingCombinations } from "@/server/services/search";

// Built per request (and cached by the CDN/proxy if desired): the catalogue changes constantly and
// the build must not depend on a database connection.
export const dynamic = "force-dynamic";

const LEGAL = ["terms", "professional-terms", "privacy", "cookies", "acceptable-use", "reporting"];
const hreflang = (l: string) => (l === "ar" ? "ar-MA" : l === "fr" ? "fr-MA" : "en");

/**
 * Sitemap with one entry per locale and hreflang alternates. Only public, indexable pages are
 * listed: published listings of approved businesses, approved business pages, categories with
 * content and category × city landings with at least LANDING_MIN_PRODUCTS listings.
 * Private areas (/account, /pro, /admin, /auth) are never listed.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [productsRows, businessRows, categorySlugs, landings] = await Promise.all([
    listPublishedProductSlugs(),
    listApprovedBusinessSlugs(),
    listIndexableCategorySlugs(),
    landingCombinations(),
  ]);

  const entries: MetadataRoute.Sitemap = [];
  const add = (path: string, opts: { lastModified?: Date; priority?: number; changeFrequency?: "daily" | "weekly" | "monthly" } = {}) => {
    const clean = path === "/" ? "" : path;
    const languages: Record<string, string> = Object.fromEntries(locales.map((l) => [hreflang(l), absoluteUrl(`/${l}${clean}`)]));
    languages["x-default"] = absoluteUrl(`/${defaultLocale}${clean}`);
    for (const l of locales) {
      entries.push({ url: absoluteUrl(`/${l}${clean}`), alternates: { languages }, ...opts });
    }
  };

  add("/", { priority: 1, changeFrequency: "daily" });
  add("/search", { priority: 0.8, changeFrequency: "daily" });
  add("/categories", { priority: 0.7, changeFrequency: "weekly" });
  add("/how-it-works", { priority: 0.4, changeFrequency: "monthly" });
  add("/for-businesses", { priority: 0.5, changeFrequency: "monthly" });
  for (const doc of LEGAL) add(`/legal/${doc}`, { priority: 0.1, changeFrequency: "monthly" });
  for (const slug of categorySlugs) add(`/categories/${slug}`, { priority: 0.7, changeFrequency: "daily" });
  for (const r of landings) add(`/categories/${r.category_slug}/${r.city_slug}`, { priority: 0.6, changeFrequency: "daily" });
  for (const p of productsRows) add(`/products/${p.slug}`, { lastModified: p.updatedAt, priority: 0.6, changeFrequency: "weekly" });
  for (const b of businessRows) add(`/businesses/${b.slug}`, { lastModified: b.updatedAt, priority: 0.5, changeFrequency: "weekly" });
  return entries;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CategoryLanding } from "@/components/search/category-landing";
import { type Locale, pickLocalized } from "@/i18n/config";
import { alternates } from "@/server/seo";
import { categoryWithChildrenIds, getCategoryBySlug, getCityBySlug } from "@/server/services/catalog";
import { countPublished, LANDING_MIN_PRODUCTS, type SearchParams } from "@/server/services/search";

type Props = { params: Promise<{ locale: string; slug: string; city: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug, city: citySlug } = await params;
  const [category, city] = await Promise.all([getCategoryBySlug(slug), getCityBySlug(citySlug)]);
  if (!category || !city) return { robots: { index: false } };
  const t = await getTranslations({ locale, namespace: "categories" });
  const name = pickLocalized(category, "name", locale as Locale);
  const cityName = pickLocalized(city, "name", locale as Locale);
  const n = await countPublished(await categoryWithChildrenIds(category.id), city.id);
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title: t("inCity", { category: name, city: cityName }),
    description: t("cityMeta", { category: name, city: cityName }),
    alternates: alternates(locale as Locale, `/categories/${slug}/${citySlug}`),
    // City landing pages are indexed only with enough genuine listings.
    robots: n < LANDING_MIN_PRODUCTS || filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function CategoryCityPage({ params, searchParams }: Props) {
  const { locale, slug, city: citySlug } = await params;
  setRequestLocale(locale);
  const [category, city] = await Promise.all([getCategoryBySlug(slug), getCityBySlug(citySlug)]);
  if (!category || !city) notFound();
  return <CategoryLanding locale={locale as Locale} category={category} city={city} sp={await searchParams} />;
}

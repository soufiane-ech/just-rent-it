import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CategoryLanding } from "@/components/search/category-landing";
import { type Locale, pickLocalized } from "@/i18n/config";
import { alternates } from "@/server/seo";
import { categoryWithChildrenIds, getCategoryBySlug } from "@/server/services/catalog";
import { countPublished, type SearchParams } from "@/server/services/search";

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { robots: { index: false } };
  const t = await getTranslations({ locale, namespace: "categories" });
  const name = pickLocalized(category, "name", locale as Locale);
  const n = await countPublished(await categoryWithChildrenIds(category.id), null);
  const filtered = Object.keys(await searchParams).length > 0;
  return {
    title: t("rentCategory", { category: name }),
    description: pickLocalized(category, "description", locale as Locale) || t("categoryMeta", { category: name }),
    alternates: alternates(locale as Locale, `/categories/${slug}`),
    // An empty category page is not indexed (no thin content).
    robots: n === 0 || filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  return <CategoryLanding locale={locale as Locale} category={category} city={null} sp={await searchParams} />;
}

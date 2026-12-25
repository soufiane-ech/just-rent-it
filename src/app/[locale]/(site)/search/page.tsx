import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SearchFilters } from "@/components/search/search-filters";
import { SearchLayout, toQuery } from "@/components/search/search-layout";
import type { Locale } from "@/i18n/config";
import { getViewer } from "@/server/auth/session";
import { alternates } from "@/server/seo";
import { attributesForCategory, getCategoryTree, listActiveCities } from "@/server/services/catalog";
import { favoriteIdsAmong } from "@/server/services/favorites";
import { parseSearchParams, searchProducts, type SearchParams } from "@/server/services/search";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "search" });
  const sp = await searchParams;
  // Filtered result pages are not indexed (avoid thin / duplicate content); the base page is.
  const filtered = Object.keys(sp).length > 0;
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: alternates(locale as Locale, "/search"),
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const s = parseSearchParams(sp);
  const [t, result, tree, cities, viewer] = await Promise.all([
    getTranslations("search"),
    searchProducts(s),
    getCategoryTree(),
    listActiveCities(),
    getViewer(),
  ]);
  const attributes = result.categoryId ? await attributesForCategory(result.categoryId) : [];
  const favorites = await favoriteIdsAmong(viewer, result.items.map((i) => i.id));
  return (
    <SearchLayout
      header={
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{s.q ? t("resultsFor", { q: s.q }) : t("title")}</h1>
          <p className="mt-1 text-text-muted">{t("subtitle")}</p>
        </div>
      }
      filters={(p) => <SearchFilters idPrefix={p} s={s} tree={tree} cities={cities} attributes={attributes} action={`/${locale}/search`} />}
      items={result.items}
      total={result.total}
      page={result.page}
      pageCount={result.pageCount}
      pathname="/search"
      query={toQuery(sp)}
      favorites={favorites}
      dateError={result.dateError}
    />
  );
}

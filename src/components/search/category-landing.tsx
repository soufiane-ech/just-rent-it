import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { type Locale, pickLocalized } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/server/auth/session";
import { absoluteUrl, jsonLd } from "@/server/seo";
import { attributesForCategory, type Category, type City, getCategoryTree, listActiveCities } from "@/server/services/catalog";
import { favoriteIdsAmong } from "@/server/services/favorites";
import { parseSearchParams, searchProducts, type SearchParams } from "@/server/services/search";
import { SearchFilters } from "./search-filters";
import { SearchLayout, toQuery } from "./search-layout";

/** Category (optionally × city) landing page built on the real search engine. */
export async function CategoryLanding({ locale, category, city, sp }: { locale: Locale; category: Category; city: City | null; sp: SearchParams }) {
  const s = parseSearchParams({ ...sp, category: category.slug, city: city?.slug });
  const [t, result, tree, cities, attributes, viewer] = await Promise.all([
    getTranslations("categories"),
    searchProducts(s),
    getCategoryTree(),
    listActiveCities(),
    attributesForCategory(category.id),
    getViewer(),
  ]);
  const favorites = await favoriteIdsAmong(viewer, result.items.map((i) => i.id));
  const name = pickLocalized(category, "name", locale);
  const cityName = city ? pickLocalized(city, "name", locale) : null;
  const description = pickLocalized(category, "description", locale);
  const node = tree.find((n) => n.id === category.id) ?? tree.find((n) => n.children.some((c) => c.id === category.id));
  const parent = node && node.id !== category.id ? node : null;
  const children = node && node.id === category.id ? node.children : [];
  const path = city ? `/categories/${category.slug}/${city.slug}` : `/categories/${category.slug}`;
  const crumbs = [
    { name: t("title"), url: absoluteUrl(`/${locale}/categories`) },
    ...(parent ? [{ name: pickLocalized(parent, "name", locale), url: absoluteUrl(`/${locale}/categories/${parent.slug}`) }] : []),
    { name, url: absoluteUrl(`/${locale}/categories/${category.slug}`) },
    ...(city && cityName ? [{ name: cityName, url: absoluteUrl(`/${locale}${path}`) }] : []),
  ];
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })),
        })}
      />
      <SearchLayout
        header={
          <div>
            <nav aria-label={t("breadcrumb")} className="mb-3 text-sm text-text-muted">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li><Link href="/categories" className="hover:underline">{t("title")}</Link></li>
                {parent ? (
                  <li className="flex items-center gap-1.5">
                    <ChevronRight className="rtl-flip h-3.5 w-3.5" aria-hidden />
                    <Link href={`/categories/${parent.slug}`} className="hover:underline">{pickLocalized(parent, "name", locale)}</Link>
                  </li>
                ) : null}
                {city ? (
                  <li className="flex items-center gap-1.5">
                    <ChevronRight className="rtl-flip h-3.5 w-3.5" aria-hidden />
                    <Link href={`/categories/${category.slug}`} className="hover:underline">{name}</Link>
                  </li>
                ) : null}
              </ol>
            </nav>
            <h1 className="text-2xl font-bold sm:text-3xl">{cityName ? t("inCity", { category: name, city: cityName }) : t("rentCategory", { category: name })}</h1>
            {description ? <p className="mt-2 max-w-3xl text-text-muted">{description}</p> : null}
            {children.length ? (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("subcategories")}>
                {children.map((ch) => (
                  <li key={ch.id}>
                    <Link href={city ? `/categories/${ch.slug}/${city.slug}` : `/categories/${ch.slug}`} className="inline-block rounded-full border border-sand-300 bg-white px-3 py-1.5 text-sm hover:border-ink-700">
                      {pickLocalized(ch, "name", locale)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        }
        filters={(p) => (
          <SearchFilters idPrefix={p} s={s} tree={tree} cities={cities} attributes={attributes} action={`/${locale}${path}`} fixedCategory={category.slug} fixedCity={city?.slug} />
        )}
        items={result.items}
        total={result.total}
        page={result.page}
        pageCount={result.pageCount}
        pathname={path}
        query={toQuery(sp)}
        favorites={favorites}
        dateError={result.dateError}
      />
    </>
  );
}

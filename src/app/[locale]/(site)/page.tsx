import { ArrowRight, CalendarCheck, MessageSquare, Search, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CategoryIcon } from "@/components/category-icon";
import { ProductCard, ProductGrid } from "@/components/product/product-card";
import { VerifiedBadge } from "@/components/product/verified-badge";
import { ButtonLink } from "@/components/ui/button";
import { RatingSummary } from "@/components/ui/rating";
import { type Locale, pickLocalized } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { mediaUrl } from "@/lib/media";
import { getViewer } from "@/server/auth/session";
import { absoluteUrl, alternates, jsonLd } from "@/server/seo";
import { listShowcaseBusinesses } from "@/server/services/businesses";
import { getCategoryTree, listActiveCities } from "@/server/services/catalog";
import { favoriteIdsAmong } from "@/server/services/favorites";
import { listLatestProducts } from "@/server/services/products";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: alternates(locale as Locale, "/") };
}

export default async function HomePage({ params }: Props) {
  const { locale: l } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const [t, tree, cities, latest, businesses, viewer] = await Promise.all([
    getTranslations("home"),
    getCategoryTree(),
    listActiveCities(),
    listLatestProducts(8),
    listShowcaseBusinesses(6),
    getViewer(),
  ]);
  const favorites = await favoriteIdsAmong(viewer, latest.map((p) => p.id));
  const homeCategories = tree.slice(0, 12);
  const field = "h-12 w-full rounded-md border border-sand-300 bg-white px-3 text-[0.95rem] focus:border-ink-700 focus:outline-none focus:ring-2 focus:ring-ink-700/20";

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Just Rent It",
          url: absoluteUrl(`/${locale}`),
          inLanguage: locale,
          potentialAction: { "@type": "SearchAction", target: `${absoluteUrl(`/${locale}/search`)}?q={search_term_string}`, "query-input": "required name=search_term_string" },
        })}
      />
      <section className="relative overflow-hidden bg-ink-800 text-white">
        <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 h-96 w-96 rounded-full border-[48px] border-white/5" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 end-40 h-72 w-72 rounded-full border-[36px] border-clay-500/20" />
        <div className="container-page relative py-14 sm:py-20">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">{t("heroTitle")}</h1>
          <p className="mt-4 max-w-xl text-lg text-white/80">{t("heroSubtitle")}</p>
          <form action={`/${locale}/search`} method="get" role="search" className="mt-8 grid max-w-3xl gap-2 rounded-lg bg-white p-2 text-text shadow-raised sm:grid-cols-[1.4fr_1fr_1fr_auto]">
            <label className="sr-only" htmlFor="hero-q">{t("searchLabel")}</label>
            <input id="hero-q" name="q" type="search" placeholder={t("searchPlaceholder")} className={field} maxLength={100} />
            <label className="sr-only" htmlFor="hero-cat">{t("categoryLabel")}</label>
            <select id="hero-cat" name="category" className={field} defaultValue="">
              <option value="">{t("anyCategory")}</option>
              {tree.map((c) => (
                <option key={c.id} value={c.slug}>{pickLocalized(c, "name", locale)}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="hero-city">{t("cityLabel")}</label>
            <select id="hero-city" name="city" className={field} defaultValue="">
              <option value="">{t("anyCity")}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.slug}>{pickLocalized(c, "name", locale)}</option>
              ))}
            </select>
            <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-clay-600 px-6 font-semibold text-white hover:bg-clay-700">
              <Search className="h-4 w-4" aria-hidden />
              {t("searchButton")}
            </button>
          </form>
          <p className="mt-4 flex items-center gap-2 text-sm text-white/75">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            {t("trustLine")}
          </p>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16" aria-labelledby="cat-h">
        <div className="flex items-end justify-between gap-4">
          <h2 id="cat-h" className="text-2xl font-bold">{t("categoriesTitle")}</h2>
          <Link href="/categories" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700 hover:underline">
            {t("allCategories")}
            <ArrowRight className="rtl-flip h-4 w-4" aria-hidden />
          </Link>
        </div>
        {/* Balanced, centred rows whatever the number of categories: one row on desktop up to 8
            (two equal rows above), 4 + n centred on tablets, 2 per row on phones. */}
        <ul
          className="mt-6 flex flex-wrap justify-center gap-3 lg:grid lg:grid-cols-[repeat(var(--cat-cols),minmax(0,1fr))]"
          style={{ "--cat-cols": homeCategories.length <= 8 ? homeCategories.length : Math.ceil(homeCategories.length / 2) } as CSSProperties}
        >
          {homeCategories.map((c) => (
            <li key={c.id} className="w-[calc(50%-0.375rem)] sm:w-[calc(33.333%-0.5rem)] md:w-[calc(25%-0.5625rem)] lg:w-auto">
              <Link href={`/categories/${c.slug}`} className="flex h-full flex-col items-center gap-3 rounded-lg border border-sand-300 bg-white px-3 py-5 text-center text-sm font-semibold shadow-card transition hover:border-ink-700">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-ink-50 text-ink-800">
                  <CategoryIcon name={c.icon} className="h-6 w-6" />
                </span>
                {pickLocalized(c, "name", locale)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {latest.length ? (
        <section className="container-page pb-12 sm:pb-16" aria-labelledby="latest-h">
          <div className="flex items-end justify-between gap-4">
            <h2 id="latest-h" className="text-2xl font-bold">{t("latestTitle")}</h2>
            <Link href={{ pathname: "/search", query: { sort: "newest" } }} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700 hover:underline">
              {t("seeAll")}
              <ArrowRight className="rtl-flip h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="mt-6">
            <ProductGrid>
              {latest.map((p, i) => (
                <ProductCard key={p.id} product={p} favorite={favorites.has(p.id)} priority={i < 4} />
              ))}
            </ProductGrid>
          </div>
        </section>
      ) : null}

      <section className="bg-sand-200/60 py-12 sm:py-16" aria-labelledby="how-h">
        <div className="container-page">
          <h2 id="how-h" className="text-2xl font-bold">{t("howTitle")}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              { icon: Search, k: "step1" },
              { icon: MessageSquare, k: "step2" },
              { icon: CalendarCheck, k: "step3" },
            ].map(({ icon: Icon, k }, i) => (
              <li key={k} className="rounded-lg bg-white p-6 shadow-card">
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-clay-600 font-bold text-white">{i + 1}</span>
                  <Icon className="h-5 w-5 text-ink-700" aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold">{t(`${k}Title`)}</h3>
                <p className="mt-1 text-sm text-text-muted">{t(`${k}Body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {businesses.length ? (
        <section className="container-page py-12 sm:py-16" aria-labelledby="biz-h">
          <h2 id="biz-h" className="text-2xl font-bold">{t("businessesTitle")}</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {businesses.map((b) => (
              <li key={b.id}>
                <Link href={`/businesses/${b.slug}`} className="flex items-center gap-4 rounded-lg border border-sand-300 bg-white p-4 shadow-card hover:border-ink-700">
                  {b.logoKey ? (
                     
                    <img src={mediaUrl(b.logoKey, 128)} alt="" className="h-14 w-14 rounded-md object-cover" loading="lazy" />
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-md bg-ink-800 text-xl font-bold text-white" aria-hidden>{b.name.charAt(0)}</span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{b.name}</span>
                    <span className="block text-sm text-text-muted">
                      {b.city ? pickLocalized(b.city, "name", locale) : null} · {t("listingCount", { count: b.productCount })}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      {b.verifiedAt ? <VerifiedBadge /> : null}
                      <RatingSummary avg={b.ratingAvg} count={b.ratingCount} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="container-page pb-4" aria-labelledby="pro-h">
        <div className="grid items-center gap-6 rounded-xl bg-clay-600 p-8 text-white sm:p-10 md:grid-cols-[1fr_auto]">
          <div>
            <h2 id="pro-h" className="text-2xl font-bold">{t("proTitle")}</h2>
            <p className="mt-2 max-w-xl text-white/85">{t("proBody")}</p>
          </div>
          <ButtonLink href="/for-businesses" size="lg" className="bg-white text-clay-700 hover:bg-sand-100">
            {t("proCta")}
          </ButtonLink>
        </div>
      </section>
    </>
  );
}

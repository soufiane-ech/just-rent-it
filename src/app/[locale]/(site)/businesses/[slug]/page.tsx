import { Clock, Globe, Mail, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactBusinessDialog } from "@/components/product/contact-business-dialog";
import { ContactButtons } from "@/components/product/contact-buttons";
import { ProductCard, ProductGrid } from "@/components/product/product-card";
import { VerifiedBadge } from "@/components/product/verified-badge";
import { ReportDialog } from "@/components/report-dialog";
import { ReviewList } from "@/components/reviews/review-list";
import { EmptyState } from "@/components/ui/empty-state";
import { RatingSummary } from "@/components/ui/rating";
import { type Locale, pickLocalized } from "@/i18n/config";
import { mediaSrcSet, mediaUrl, COVER_WIDTHS } from "@/lib/media";
import { getViewer, loadBusinessForUser } from "@/server/auth/session";
import { visitorKey } from "@/server/http/visitor";
import { DAYS } from "@/server/validation";
import { absoluteUrl, alternates, jsonLd } from "@/server/seo";
import { track } from "@/server/services/analytics";
import { getPublicBusinessBySlug } from "@/server/services/businesses";
import { favoriteIdsAmong } from "@/server/services/favorites";
import { listBusinessPublicProducts } from "@/server/services/products";
import { listPublishedReviews } from "@/server/services/reviews";
import { PackageOpen } from "lucide-react";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await getPublicBusinessBySlug(slug);
  if (!data) return { robots: { index: false } };
  const t = await getTranslations({ locale, namespace: "business" });
  const city = data.city ? pickLocalized(data.city, "name", locale as Locale) : "";
  return {
    title: city ? `${data.business.name} — ${city}` : data.business.name,
    description: (data.business.description ?? t("metaDescription", { name: data.business.name })).replace(/\s+/g, " ").slice(0, 160),
    alternates: alternates(locale as Locale, `/businesses/${slug}`),
    openGraph: data.business.coverKey ? { images: [{ url: mediaUrl(data.business.coverKey, 1600) }] } : undefined,
  };
}

export default async function BusinessPage({ params }: Props) {
  const { locale: l, slug } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const data = await getPublicBusinessBySlug(slug);
  if (!data) notFound();
  const { business, city, categories } = data;
  const [t, viewer] = await Promise.all([getTranslations("business"), getViewer()]);
  const [items, reviews, membership, visitor] = await Promise.all([
    listBusinessPublicProducts(business.id),
    listPublishedReviews({ businessId: business.id }, 20),
    viewer ? loadBusinessForUser(viewer.id) : Promise.resolve(null),
    visitorKey(),
  ]);
  const own = membership?.business.id === business.id;
  if (!own) await track({ type: "business_view", businessId: business.id, userId: viewer?.id ?? null, visitorId: visitor });
  const favorites = await favoriteIdsAmong(viewer, items.map((i) => i.id));
  const cityName = city ? pickLocalized(city, "name", locale) : null;
  const hours = business.openingHours ?? null;

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@type": "LocalBusiness",
          name: business.name,
          description: business.description ?? undefined,
          url: absoluteUrl(`/${locale}/businesses/${business.slug}`),
          image: business.logoKey ? mediaUrl(business.logoKey, 256) : undefined,
          telephone: business.publicPhone ?? undefined,
          address: cityName ? { "@type": "PostalAddress", addressLocality: cityName, streetAddress: business.address ?? undefined, addressCountry: "MA" } : undefined,
          ...(business.ratingCount > 0 && business.ratingAvg
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(business.ratingAvg), reviewCount: business.ratingCount, bestRating: 5, worstRating: 1 } }
            : {}),
        })}
      />
      <div className="relative h-40 bg-ink-800 sm:h-56">
        {business.coverKey ? (
           
          <img src={mediaUrl(business.coverKey, 1600)} srcSet={mediaSrcSet(business.coverKey, COVER_WIDTHS)} sizes="100vw" alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="container-page">
        <div className="-mt-10 flex flex-wrap items-end gap-4 sm:-mt-12">
          {business.logoKey ? (
             
            <img src={mediaUrl(business.logoKey, 256)} alt="" className="h-20 w-20 rounded-lg border-4 border-white bg-white object-cover shadow-card sm:h-24 sm:w-24" />
          ) : (
            <span className="grid h-20 w-20 place-items-center rounded-lg border-4 border-white bg-clay-600 text-3xl font-bold text-white shadow-card sm:h-24 sm:w-24" aria-hidden>
              {business.name.charAt(0)}
            </span>
          )}
          <div className="min-w-0 pb-1">
            <h1 className="text-2xl font-bold sm:text-3xl">{business.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
              {cityName ? <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" aria-hidden />{cityName}</span> : null}
              {business.verifiedAt ? <VerifiedBadge /> : null}
              <RatingSummary avg={business.ratingAvg} count={business.ratingCount} />
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            {business.description ? <p className="whitespace-pre-line leading-relaxed">{business.description}</p> : null}
            {categories.length ? (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("categories")}>
                {categories.map((c) => (
                  <li key={c.id} className="rounded-full bg-sand-200 px-3 py-1 text-sm">{pickLocalized(c, "name", locale)}</li>
                ))}
              </ul>
            ) : null}

            <section className="mt-10" aria-labelledby="catalog-h">
              <h2 id="catalog-h" className="mb-5 text-xl font-bold">{t("catalog", { count: items.length })}</h2>
              {items.length ? (
                <ProductGrid>
                  {items.map((p) => (
                    <ProductCard key={p.id} product={p} favorite={favorites.has(p.id)} showFavorite={!own} />
                  ))}
                </ProductGrid>
              ) : (
                <EmptyState icon={PackageOpen} title={t("noProducts")} />
              )}
            </section>

            <section className="mt-12" aria-labelledby="b-reviews-h">
              <h2 id="b-reviews-h" className="text-xl font-bold">{t("reviews")}</h2>
              <ReviewList reviews={reviews} businessName={business.name} />
            </section>
          </div>

          <aside className="grid content-start gap-4">
            <div className="rounded-lg border border-sand-300 bg-white p-5 shadow-card">
              <h2 className="font-semibold">{t("contact")}</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {business.address ? <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden />{business.address}</li> : null}
                {business.serviceArea ? <li className="text-text-muted">{t("serviceArea")}: {business.serviceArea}</li> : null}
                {business.publicEmail ? <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden /><a href={`mailto:${business.publicEmail}`} className="break-all underline">{business.publicEmail}</a></li> : null}
                {business.website ? (
                  <li className="flex gap-2">
                    <Globe className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden />
                    <a href={business.website} target="_blank" rel="noopener noreferrer nofollow ugc" className="break-all underline">{business.website.replace(/^https?:\/\//, "")}</a>
                  </li>
                ) : null}
              </ul>
              {!own ? (
                <div className="mt-4 grid gap-2">
                  {viewer ? <ContactBusinessDialog businessId={business.id} businessName={business.name} /> : null}
                  <ContactButtons businessId={business.id} whatsapp={business.whatsappPhone} phone={business.publicPhone} />
                </div>
              ) : null}
            </div>
            {hours && Object.keys(hours).length ? (
              <div className="rounded-lg border border-sand-300 bg-white p-5 shadow-card">
                <h2 className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" aria-hidden />{t("openingHours")}</h2>
                <dl className="mt-3 space-y-1 text-sm">
                  {DAYS.map((d) => {
                    const h = hours[d];
                    return (
                      <div key={d} className="flex justify-between gap-4">
                        <dt className="text-text-muted">{t(`days.${d}`)}</dt>
                        <dd dir="ltr">{h ? `${h.open} – ${h.close}` : t("closed")}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            ) : null}
            {business.rentalConditions ? (
              <div className="rounded-lg border border-sand-300 bg-white p-5 shadow-card">
                <h2 className="font-semibold">{t("conditions")}</h2>
                <p className="mt-2 whitespace-pre-line text-sm text-text-muted">{business.rentalConditions}</p>
              </div>
            ) : null}
            <ReportDialog targetType="business" targetId={business.id} label={t("report")} />
          </aside>
        </div>
      </div>
    </div>
  );
}

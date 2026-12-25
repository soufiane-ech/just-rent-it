import { CalendarClock, Check, ChevronRight, MapPin, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { ContactBusinessDialog } from "@/components/product/contact-business-dialog";
import { ContactButtons } from "@/components/product/contact-buttons";
import { FavoriteButton } from "@/components/product/favorite-button";
import { Gallery } from "@/components/product/gallery";
import { ProductCard, ProductGrid } from "@/components/product/product-card";
import { RequestPanel } from "@/components/product/request-panel";
import { VerifiedBadge } from "@/components/product/verified-badge";
import { ReportDialog } from "@/components/report-dialog";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money, PriceTag } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { RatingSummary } from "@/components/ui/rating";
import { ReviewList } from "@/components/reviews/review-list";
import { utcToZonedLocalInput } from "@/domain/time";
import { type Locale, pickLocalized } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { mediaUrl } from "@/lib/media";
import { getViewer, loadBusinessForUser } from "@/server/auth/session";
import { visitorKey } from "@/server/http/visitor";
import { absoluteUrl, alternates, jsonLd } from "@/server/seo";
import { track } from "@/server/services/analytics";
import { favoriteIdsAmong } from "@/server/services/favorites";
import { getPublicProductBySlug, listRelatedProducts } from "@/server/services/products";
import { listPublishedReviews } from "@/server/services/reviews";

type Params = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await getPublicProductBySlug(slug);
  if (!data) return { robots: { index: false } };
  const city = pickLocalized(data.city, "name", locale as Locale);
  const description = (data.product.description || data.product.title).replace(/\s+/g, " ").slice(0, 160);
  const image = data.images[0];
  return {
    title: `${data.product.title} — ${city}`,
    description,
    alternates: alternates(locale as Locale, `/products/${slug}`),
    openGraph: { title: data.product.title, description, images: image ? [{ url: mediaUrl(image.storageKey, 1600) }] : undefined, type: "website" },
  };
}

export default async function ProductPage({ params }: Params) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale as Locale;
  setRequestLocale(locale);
  const data = await getPublicProductBySlug(slug);
  if (!data) notFound();
  const { product, business, category, parentCategory, city, prices, images, attributeDefs } = data;
  const [t, format, viewer] = await Promise.all([getTranslations("product"), getFormatter(), getViewer()]);
  const [reviews, related, membership, favs, visitor] = await Promise.all([
    listPublishedReviews({ productId: product.id }, 10),
    listRelatedProducts(product.id, category.id, city.id, 4),
    viewer ? loadBusinessForUser(viewer.id) : Promise.resolve(null),
    favoriteIdsAmong(viewer, [product.id]),
    visitorKey(),
  ]);
  const isOwnBusiness = membership?.business.id === business.id;
  if (!isOwnBusiness) await track({ type: "product_view", productId: product.id, businessId: business.id, userId: viewer?.id ?? null, visitorId: visitor });
  const relatedFavs = await favoriteIdsAmong(viewer, related.map((r) => r.id));

  const cityName = pickLocalized(city, "name", locale);
  const categoryName = pickLocalized(category, "name", locale);
  const sortedPrices = [...prices].sort((a, b) => ["hour", "day", "week"].indexOf(a.unit) - ["hour", "day", "week"].indexOf(b.unit));
  const attributes = attributeDefs
    .map((def) => {
      const raw = product.attributes[def.key];
      if (raw === undefined || raw === null || raw === "") return null;
      let value: string;
      if (def.type === "boolean") value = raw ? t("yes") : t("no");
      else if (def.type === "select") {
        const opt = def.options.find((o) => o.value === raw);
        value = opt ? pickLocalized(opt, "label", locale) : String(raw);
      } else value = `${typeof raw === "number" ? format.number(raw) : String(raw)}${def.unit ? ` ${def.unit}` : ""}`;
      return { key: def.key, label: pickLocalized(def, "label", locale), value };
    })
    .filter((a): a is { key: string; label: string; value: string } => a !== null);

  const productUrl = absoluteUrl(`/${locale}/products/${product.slug}`);
  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description || undefined,
    image: images.slice(0, 4).map((i) => mediaUrl(i.storageKey, 1600)),
    category: categoryName,
    brand: { "@type": "Organization", name: business.name },
    url: productUrl,
    ...(product.ratingCount > 0 && product.ratingAvg
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(product.ratingAvg), reviewCount: product.ratingCount, bestRating: 5, worstRating: 1 } }
      : {}),
    ...(product.pricingMode === "priced" && product.displayPriceCents
      ? {
          offers: {
            "@type": "Offer",
            priceCurrency: "MAD",
            price: (product.displayPriceCents / 100).toFixed(2),
            availability: "https://schema.org/InStock",
            url: productUrl,
            seller: { "@type": "Organization", name: business.name },
          },
        }
      : {}),
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      parentCategory ? { name: pickLocalized(parentCategory, "name", locale), url: absoluteUrl(`/${locale}/categories/${parentCategory.slug}`) } : null,
      { name: categoryName, url: absoluteUrl(`/${locale}/categories/${category.slug}`) },
      { name: product.title, url: productUrl },
    ]
      .filter(Boolean)
      .map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c!.name, item: c!.url })),
  };
  const nowLocal = utcToZonedLocalInput(new Date());

  return (
    <div className="container-page py-6 sm:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(structured)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(breadcrumb)} />
      <nav aria-label={t("breadcrumb")} className="mb-5 text-sm text-text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:underline">{t("home")}</Link></li>
          {parentCategory ? (
            <li className="flex items-center gap-1.5">
              <ChevronRight className="rtl-flip h-3.5 w-3.5" aria-hidden />
              <Link href={`/categories/${parentCategory.slug}`} className="hover:underline">{pickLocalized(parentCategory, "name", locale)}</Link>
            </li>
          ) : null}
          <li className="flex items-center gap-1.5">
            <ChevronRight className="rtl-flip h-3.5 w-3.5" aria-hidden />
            <Link href={`/categories/${category.slug}`} className="hover:underline">{categoryName}</Link>
          </li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10">
        <div className="min-w-0">
          <Gallery images={images.map((i) => ({ key: i.storageKey, alt: i.altText, width: i.width, height: i.height }))} title={product.title} />

          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{product.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
                <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" aria-hidden />{cityName}</span>
                <RatingSummary avg={product.ratingAvg} count={product.ratingCount} />
                {product.condition ? <span>{t("conditionLabel")}: {t(`condition.${product.condition}`)}</span> : null}
              </p>
            </div>
            {!isOwnBusiness ? <FavoriteButton productId={product.id} initial={favs.has(product.id)} className="relative" /> : null}
          </div>

          {product.description ? (
            <section className="mt-8" aria-labelledby="desc-h">
              <h2 id="desc-h" className="text-lg font-bold">{t("description")}</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-text">{product.description}</p>
            </section>
          ) : null}

          {attributes.length ? (
            <section className="mt-8" aria-labelledby="spec-h">
              <h2 id="spec-h" className="text-lg font-bold">{t("specifications")}</h2>
              <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
                {attributes.map((a) => (
                  <div key={a.key} className="flex justify-between gap-4 border-b border-sand-200 py-2.5 text-sm">
                    <dt className="text-text-muted">{a.label}</dt>
                    <dd className="text-end font-medium">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label={t("rentalInfo")}>
            <div className="rounded-lg border border-sand-300 bg-white p-4">
              <h2 className="flex items-center gap-2 font-semibold"><Truck className="h-4 w-4" aria-hidden />{t("fulfillment")}</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {product.pickupAvailable ? <li className="flex items-center gap-2"><Check className="h-4 w-4 text-leaf-700" aria-hidden />{t("pickup")}</li> : null}
                {product.deliveryAvailable ? <li className="flex items-center gap-2"><Check className="h-4 w-4 text-leaf-700" aria-hidden />{t("delivery")}</li> : null}
              </ul>
              {product.deliveryInfo ? <p className="mt-2 text-sm text-text-muted">{product.deliveryInfo}</p> : null}
            </div>
            <div className="rounded-lg border border-sand-300 bg-white p-4">
              <h2 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4" aria-hidden />{t("terms")}</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {product.minRentalHours ? <li>{t("minDuration", { hours: product.minRentalHours })}</li> : null}
                <li>{product.depositAmountCents ? <>{t("deposit")}: <Money cents={product.depositAmountCents} className="font-semibold" /></> : t("noDeposit")}</li>
              </ul>
            </div>
          </section>

          {product.rentalConditions || business.rentalConditions ? (
            <section className="mt-8" aria-labelledby="cond-h">
              <h2 id="cond-h" className="text-lg font-bold">{t("conditions")}</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text-muted">{product.rentalConditions || business.rentalConditions}</p>
            </section>
          ) : null}

          <section className="mt-10" aria-labelledby="reviews-h">
            <h2 id="reviews-h" className="text-lg font-bold">{t("reviews")}</h2>
            <ReviewList reviews={reviews} businessName={business.name} />
          </section>

          <div className="mt-8">
            <ReportDialog targetType="product" targetId={product.id} label={t("reportListing")} />
          </div>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start" aria-label={t("rentPanel")}>
          <Card className="p-5">
            <PriceTag cents={product.displayPriceCents} unit={product.displayPriceUnit} pricingMode={product.pricingMode} from className="text-2xl" />
            {product.pricingMode === "priced" && sortedPrices.length > 1 ? (
              <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                {sortedPrices.map((p) => (
                  <li key={p.unit} className="rounded-md bg-sand-100 px-2 py-2">
                    <span className="block text-xs text-text-muted">{t(`per.${p.unit}`)}</span>
                    <Money cents={p.amountCents} className="font-semibold" />
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-5 border-t border-sand-200 pt-5">
              {isOwnBusiness ? (
                <Notice tone="info">{t("ownListing")}</Notice>
              ) : viewer ? (
                <RequestPanel
                  productId={product.id}
                  pricingMode={product.pricingMode}
                  pickup={product.pickupAvailable}
                  delivery={product.deliveryAvailable}
                  maxQuantity={Math.max(1, product.totalQuantity - product.unavailableQuantity)}
                  minLocal={nowLocal}
                />
              ) : (
                <div className="grid gap-3">
                  <p className="text-sm text-text-muted">{t("signInToRequest")}</p>
                  <ButtonLink href={{ pathname: "/auth/sign-in", query: { next: `/${locale}/products/${product.slug}` } }} size="lg" className="w-full">
                    {t("signInCta")}
                  </ButtonLink>
                  <ButtonLink href={{ pathname: "/auth/sign-up", query: { next: `/${locale}/products/${product.slug}` } }} variant="secondary" className="w-full">
                    {t("createAccountCta")}
                  </ButtonLink>
                </div>
              )}
            </div>
          </Card>

          <Card className="mt-4 p-5">
            <div className="flex items-center gap-3">
              {business.logoKey ? (
                 
                <img src={mediaUrl(business.logoKey, 128)} alt="" className="h-12 w-12 rounded-md border border-sand-200 object-cover" />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-md bg-ink-800 text-lg font-bold text-white" aria-hidden>{business.name.charAt(0)}</span>
              )}
              <div className="min-w-0">
                <Link href={`/businesses/${business.slug}`} className="block truncate font-semibold hover:underline">{business.name}</Link>
                <div className="flex flex-wrap items-center gap-2">
                  {business.verifiedAt ? <VerifiedBadge /> : <span className="inline-flex items-center gap-1 text-xs text-text-muted"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />{t("approvedBusiness")}</span>}
                  <RatingSummary avg={business.ratingAvg} count={business.ratingCount} />
                </div>
              </div>
            </div>
            {!isOwnBusiness ? (
              <div className="mt-4 grid gap-2">
                {viewer ? <ContactBusinessDialog businessId={business.id} productId={product.id} businessName={business.name} /> : null}
                <ContactButtons businessId={business.id} productId={product.id} whatsapp={business.whatsappPhone} phone={business.publicPhone} productTitle={product.title} />
              </div>
            ) : null}
            <p className="mt-4 flex items-start gap-2 text-xs text-text-muted">
              <PackageCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {t("intermediaryNote")}
            </p>
          </Card>
        </aside>
      </div>

      {related.length ? (
        <section className="mt-16" aria-labelledby="related-h">
          <h2 id="related-h" className="mb-5 text-xl font-bold">{t("related")}</h2>
          <ProductGrid>
            {related.map((p) => (
              <ProductCard key={p.id} product={p} favorite={relatedFavs.has(p.id)} />
            ))}
          </ProductGrid>
        </section>
      ) : null}
    </div>
  );
}

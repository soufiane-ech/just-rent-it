import { ImageOff, MapPin } from "lucide-react";
import { useLocale } from "next-intl";
import { type Locale, pickLocalized } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { mediaSrcSet, mediaUrl, PRODUCT_IMAGE_WIDTHS } from "@/lib/media";
import type { ProductCardData } from "@/server/services/products";
import { PriceTag } from "../ui/money";
import { RatingSummary } from "../ui/rating";
import { FavoriteButton } from "./favorite-button";
import { VerifiedBadge } from "./verified-badge";

export function ProductCard({ product, favorite, showFavorite = true, priority = false }: { product: ProductCardData; favorite?: boolean; showFavorite?: boolean; priority?: boolean }) {
  const locale = useLocale() as Locale;
  const city = pickLocalized(product, "cityName", locale);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border border-sand-300 bg-white shadow-card transition-shadow hover:shadow-raised">
      <div className="relative aspect-[4/3] bg-sand-200">
        {product.imageKey ? (
           
          <img
            src={mediaUrl(product.imageKey, 480)}
            srcSet={mediaSrcSet(product.imageKey, PRODUCT_IMAGE_WIDTHS)}
            sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw"
            alt={product.imageAlt ?? product.title}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-text-subtle">
            <ImageOff className="h-8 w-8" aria-hidden />
          </div>
        )}
        {showFavorite ? <FavoriteButton productId={product.id} initial={favorite ?? false} className="absolute end-2 top-2" /> : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-2 font-semibold leading-snug">
          <Link href={`/products/${product.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">
            {product.title}
          </Link>
        </h3>
        <p className="flex items-center gap-1 text-sm text-text-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{city}</span>
          <span aria-hidden>·</span>
          <span className="truncate">{product.businessName}</span>
          {product.businessVerified ? <VerifiedBadge compact /> : null}
        </p>
        <RatingSummary avg={product.ratingAvg} count={product.ratingCount} />
        <div className="mt-auto pt-2">
          <PriceTag cents={product.displayPriceCents} unit={product.displayPriceUnit} pricingMode={product.pricingMode} from />
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">{children}</div>;
}

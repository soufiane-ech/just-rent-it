import { Heart } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductCard, ProductGrid } from "@/components/product/product-card";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { listFavorites } from "@/server/services/favorites";

export default async function FavoritesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("favorites"), listFavorites(viewer)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {items.length ? (
        <ProductGrid>
          {items.map(({ isAvailable, ...p }) =>
            isAvailable ? (
              <ProductCard key={p.id} product={p} favorite />
            ) : (
              <div key={p.id} className="relative rounded-lg border border-dashed border-sand-400 bg-sand-100 p-4">
                <p className="font-semibold text-text-muted">{p.title}</p>
                <p className="mt-1 text-sm text-text-muted">{t("unavailable")}</p>
              </div>
            ),
          )}
        </ProductGrid>
      ) : (
        <EmptyState icon={Heart} title={t("emptyTitle")} description={t("emptyBody")} action={<ButtonLink href="/search">{t("explore")}</ButtonLink>} />
      )}
    </>
  );
}

import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductForm } from "@/components/pro/product-form";
import { ProductImages } from "@/components/pro/product-images";
import { ProductTransitions } from "@/components/pro/product-transitions";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { centsToDecimalString } from "@/domain/money";
import { productMachine, type ProductStatus } from "@/domain/state-machines";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { getBusinessProduct, MAX_IMAGES_PER_PRODUCT } from "@/server/services/products";
import { productFormData } from "@/server/services/pro-view";
import { uuidSchema } from "@/server/validation";

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, data, form, sp] = await Promise.all([getTranslations("pro.products"), getBusinessProduct(ctx, id), productFormData(locale as Locale), searchParams]);
  if (!data) notFound();
  const { product: p, prices, images } = data;
  const status = p.status as ProductStatus;
  const price = (u: "hour" | "day" | "week") => {
    const row = prices.find((x) => x.unit === u);
    return row ? centsToDecimalString(row.amountCents) : "";
  };
  let targets = productMachine.targets(status, "business");
  if (!p.approvedAt) targets = targets.filter((s) => s !== "published");
  if (p.approvedAt && status === "unpublished") targets = targets.filter((s) => s !== "pending_review");
  if (!ctx.can.submitProducts) targets = targets.filter((s) => s !== "pending_review" && s !== "published");
  const editable = status !== "archived" && (status === "draft" || status === "rejected" ? ctx.can.manageDraftProducts : ctx.can.publishProducts);
  return (
    <>
      <PageHeader
        back={<Link href="/pro/products" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={p.title}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge kind="product" status={p.status} />
            {status === "published" ? (
              <ButtonLink href={`/products/${p.slug}`} variant="secondary" size="sm" target="_blank"><ExternalLink className="h-4 w-4" aria-hidden />{t("viewPublic")}</ButtonLink>
            ) : null}
          </div>
        }
      />
      {sp.created ? <Notice tone="success" className="mb-6" title={t("createdTitle")}>{t("createdBody")}</Notice> : null}
      {status === "rejected" && p.moderationNote ? <Notice tone="danger" className="mb-6" title={t("rejectedTitle")}>{p.moderationNote}</Notice> : null}
      {status === "pending_review" ? <Notice tone="info" className="mb-6">{t("pendingReview")}</Notice> : null}
      {status === "published" ? <Notice tone="info" className="mb-6">{t("editPublishedNote")}</Notice> : null}
      <div className="grid gap-6">
        <Card>
          <CardHeader title={t("statusTitle")} description={t("statusHint")} />
          <CardBody>
            {targets.length ? <ProductTransitions id={p.id} targets={targets} /> : <p className="text-sm text-text-muted">{t("noTransitions")}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("imagesTitle")} description={t("imagesHint")} />
          <CardBody>
            <ProductImages productId={p.id} images={images.map((i) => ({ id: i.id, key: i.storageKey, alt: i.altText }))} canEdit={status !== "archived" && ctx.can.manageDraftProducts} max={MAX_IMAGES_PER_PRODUCT} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("detailsTitle")} />
          <CardBody>
            <ProductForm
              disabled={!editable}
              cities={form.cities}
              categoryGroups={form.categoryGroups}
              attributesByCategory={form.attributesByCategory}
              defaults={{
                id: p.id,
                title: p.title,
                description: p.description,
                categoryId: p.categoryId,
                cityId: p.cityId,
                condition: p.condition ?? "",
                pricingMode: p.pricingMode,
                priceHour: price("hour"),
                priceDay: price("day"),
                priceWeek: price("week"),
                totalQuantity: p.totalQuantity,
                unavailableQuantity: p.unavailableQuantity,
                minRentalHours: p.minRentalHours ? String(p.minRentalHours) : "",
                deposit: p.depositAmountCents ? centsToDecimalString(p.depositAmountCents) : "",
                rentalConditions: p.rentalConditions ?? "",
                pickupAvailable: p.pickupAvailable,
                deliveryAvailable: p.deliveryAvailable,
                deliveryInfo: p.deliveryInfo ?? "",
                attributes: p.attributes,
              }}
            />
          </CardBody>
        </Card>
      </div>
    </>
  );
}

import { ArrowLeft } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductForm } from "@/components/pro/product-form";
import { Card, CardBody, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { productFormData } from "@/server/services/pro-view";

export default async function NewProductPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, data] = await Promise.all([getTranslations("pro.products"), productFormData(locale as Locale)]);
  return (
    <>
      <PageHeader
        back={<Link href="/pro/products" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={t("newTitle")}
        description={t("newSubtitle")}
      />
      {!ctx.can.manageDraftProducts ? <Notice tone="warning" className="mb-6">{t("cannotCreate")}</Notice> : null}
      <Card>
        <CardBody>
          <ProductForm
            disabled={!ctx.can.manageDraftProducts}
            cities={data.cities}
            categoryGroups={data.categoryGroups}
            attributesByCategory={data.attributesByCategory}
            defaults={{
              title: "",
              description: "",
              categoryId: "",
              cityId: ctx.business.cityId ?? "",
              condition: "",
              pricingMode: "priced",
              priceHour: "",
              priceDay: "",
              priceWeek: "",
              totalQuantity: 1,
              unavailableQuantity: 0,
              minRentalHours: "",
              deposit: "",
              rentalConditions: "",
              pickupAvailable: true,
              deliveryAvailable: false,
              deliveryInfo: "",
              attributes: {},
            }}
          />
        </CardBody>
      </Card>
    </>
  );
}

import { getTranslations, setRequestLocale } from "next-intl/server";
import { PlanForm } from "@/components/admin/reference-forms";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { centsToDecimalString } from "@/domain/money";
import { Link } from "@/i18n/navigation";
import { adminListBusinessSubscriptions, listPlans, monetizationEnabled } from "@/server/services/subscriptions";

export default async function AdminSubscriptionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, plans, subs] = await Promise.all([getTranslations("admin.reference"), listPlans(), adminListBusinessSubscriptions()]);
  return (
    <>
      <PageHeader title={t("plansTitle")} description={t("plansSubtitle")} />
      {!monetizationEnabled() ? <Notice tone="info" className="mb-6">{t("monetizationOff")}</Notice> : null}
      <div className="grid gap-6">
        {plans.map((p) => (
          <Card key={p.id}>
            <CardHeader title={`${p.nameFr}${p.isDefault ? ` · ${t("default")}` : ""}`} />
            <CardBody>
              <PlanForm
                plan={{
                  id: p.id,
                  code: p.code,
                  nameFr: p.nameFr,
                  nameAr: p.nameAr,
                  nameEn: p.nameEn,
                  price: p.priceCents !== null ? centsToDecimalString(p.priceCents) : "",
                  billingInterval: p.billingInterval ?? "",
                  trialDays: p.trialDays,
                  maxPublishedProducts: p.features.maxPublishedProducts != null ? String(p.features.maxPublishedProducts) : "",
                  featuredPlacement: Boolean(p.features.featuredPlacement),
                  isActive: p.isActive,
                  sortOrder: p.sortOrder,
                }}
              />
            </CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader title={t("newPlan")} />
          <CardBody><PlanForm /></CardBody>
        </Card>
        <Card>
          <CardHeader title={t("businessSubscriptions")} />
          <CardBody>
            {subs.length ? (
              <ul className="divide-y divide-sand-200 text-sm">
                {subs.map((s) => (
                  <li key={s.subscription.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/admin/businesses/${s.businessId}`} className="font-medium hover:underline">{s.businessName}</Link>
                    <span className="flex items-center gap-2">{s.plan.nameFr} <StatusBadge kind="subscription" status={s.subscription.status} /></span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-text-muted">{t("noSubscriptions")}</p>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

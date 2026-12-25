import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { type Locale, pickLocalized } from "@/i18n/config";
import { requireBusinessPage } from "@/server/auth/session";
import { getBusinessSubscription, monetizationEnabled } from "@/server/services/subscriptions";

/** Subscriptions exist in the data model but are commercially inactive in V1 (no payment). */
export default async function SubscriptionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, sub] = await Promise.all([getTranslations("pro.subscription"), getBusinessSubscription(ctx.business.id)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {!monetizationEnabled() ? <Notice tone="info" className="mb-6" title={t("freeTitle")}>{t("freeBody")}</Notice> : null}
      <Card>
        <CardHeader title={t("currentPlan")} />
        <CardBody>
          {sub ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-lg font-semibold">{pickLocalized(sub.plan, "name", locale as Locale)}</p>
              <StatusBadge kind="subscription" status={sub.subscription.status} />
            </div>
          ) : (
            <p className="text-sm text-text-muted">{t("noPlan")}</p>
          )}
        </CardBody>
      </Card>
    </>
  );
}

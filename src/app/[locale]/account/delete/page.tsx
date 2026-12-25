import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { Card, CardBody, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { hasPasswordCredential } from "@/server/services/account";

export default async function DeleteAccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, hasPassword] = await Promise.all([getTranslations("account.delete"), hasPasswordCredential(viewer.id)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <Notice tone="warning" className="mb-6" title={t("whatHappensTitle")}>
        <ul className="mt-1 list-disc space-y-1 ps-5">
          <li>{t("point1")}</li>
          <li>{t("point2")}</li>
          <li>{t("point3")}</li>
          <li>{t("point4")}</li>
        </ul>
      </Notice>
      <Card>
        <CardBody>
          <DeleteAccountForm hasPassword={hasPassword} />
        </CardBody>
      </Card>
    </>
  );
}

import { ExternalLink } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BusinessProfileForm } from "@/components/pro/business-profile-form";
import { BusinessImageForm, DocumentList, DocumentUploadForm } from "@/components/pro/upload-forms";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import type { Locale } from "@/i18n/config";
import { mediaUrl } from "@/lib/media";
import { requireBusinessPage } from "@/server/auth/session";
import { profileFormData } from "@/server/services/pro-view";

export default async function ProProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, data] = await Promise.all([getTranslations("pro.profile"), profileFormData(ctx, locale as Locale)]);
  const b = ctx.business;
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          b.status === "approved" ? (
            <ButtonLink href={`/businesses/${b.slug}`} variant="secondary" size="sm" target="_blank">
              <ExternalLink className="h-4 w-4" aria-hidden />
              {t("viewPublic")}
            </ButtonLink>
          ) : null
        }
      />
      <div className="grid gap-6">
        <Card>
          <CardHeader title={t("imagesTitle")} description={t("imagesHint")} />
          <CardBody className="grid gap-6 md:grid-cols-2">
            <div className="grid gap-3">
              {b.logoKey ? (
                 
                <img src={mediaUrl(b.logoKey, 128)} alt={t("currentLogo")} className="h-20 w-20 rounded-md border border-sand-300 object-cover" />
              ) : null}
              {ctx.can.editProfile ? <BusinessImageForm kind="logo" /> : null}
            </div>
            <div className="grid gap-3">
              {b.coverKey ? (
                 
                <img src={mediaUrl(b.coverKey, 960)} alt={t("currentCover")} className="h-20 w-full rounded-md border border-sand-300 object-cover" />
              ) : null}
              {ctx.can.editProfile ? <BusinessImageForm kind="cover" /> : null}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("detailsTitle")} />
          <CardBody>
            <BusinessProfileForm defaults={data.defaults} cities={data.cities} categories={data.categories} disabled={!ctx.can.editProfile} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("documentsTitle")} description={t("documentsHint")} />
          <CardBody className="grid gap-4">
            <DocumentList docs={data.docs} canDelete={ctx.can.editProfile} />
            {ctx.can.editProfile ? <DocumentUploadForm /> : null}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

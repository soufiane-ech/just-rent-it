import { CheckCircle2, Circle } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { becomeProfessionalAction } from "@/app/[locale]/pro/actions";
import { BusinessProfileForm } from "@/components/pro/business-profile-form";
import { DocumentList, DocumentUploadForm, SubmitForReviewButton } from "@/components/pro/upload-forms";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { getBusinessContext, requireViewer } from "@/server/auth/session";
import { profileFormData } from "@/server/services/pro-view";

export default async function OnboardingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale, `/${locale}/pro/onboarding`);
  const t = await getTranslations("pro.onboarding");
  if (viewer.accountType !== "professional") {
    return (
      <>
        <PageHeader title={t("title")} description={t("subtitle")} />
        <Card>
          <CardBody className="grid gap-4">
            <p>{t("customerAccount")}</p>
            <form action={becomeProfessionalAction}>
              <Button type="submit">{t("becomePro")}</Button>
            </form>
          </CardBody>
        </Card>
      </>
    );
  }
  const ctx = await getBusinessContext();
  const data = await profileFormData(ctx, locale as Locale);
  const status = ctx?.business.status ?? null;
  const steps = [
    { k: "profile", done: Boolean(ctx) },
    { k: "documents", done: data.docs.length > 0 },
    { k: "submit", done: status !== null && !["draft", "rejected"].includes(status) },
  ] as const;
  const editable = !ctx || ctx.can.editProfile;
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <ol className="mb-8 grid gap-2 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.k} className={cn("flex items-center gap-3 rounded-lg border p-3 text-sm", s.done ? "border-leaf-700/30 bg-leaf-100" : "border-sand-300 bg-white")}>
            {s.done ? <CheckCircle2 className="h-5 w-5 text-leaf-700" aria-hidden /> : <Circle className="h-5 w-5 text-text-subtle" aria-hidden />}
            <span><span className="sr-only">{s.done ? t("done") : t("todo")}: </span>{t("stepN", { n: i + 1 })} · {t(`steps.${s.k}`)}</span>
          </li>
        ))}
      </ol>
      {status === "submitted" || status === "under_review" ? (
        <Notice tone="info" className="mb-6" title={t("inReviewTitle")}>{t("inReviewBody")}</Notice>
      ) : null}
      {status === "approved" ? (
        <Notice tone="success" className="mb-6" title={t("approvedTitle")}>
          <p>{t("approvedBody")}</p>
          <ButtonLink href="/pro/products/new" size="sm" className="mt-3">{t("addFirstProduct")}</ButtonLink>
        </Notice>
      ) : null}
      <div className="grid gap-6">
        <Card>
          <CardHeader title={t("profileTitle")} description={t("profileHint")} />
          <CardBody>
            <BusinessProfileForm defaults={data.defaults} cities={data.cities} categories={data.categories} disabled={!editable} />
          </CardBody>
        </Card>
        {ctx ? (
          <Card>
            <CardHeader title={t("documentsTitle")} description={t("documentsHint")} />
            <CardBody className="grid gap-4">
              <DocumentList docs={data.docs} canDelete={ctx.can.editProfile} />
              {ctx.can.editProfile ? <DocumentUploadForm /> : null}
            </CardBody>
          </Card>
        ) : null}
        {ctx?.can.submitForReview ? (
          <Card>
            <CardHeader title={t("submitTitle")} description={t("submitHint")} />
            <CardBody>
              <SubmitForReviewButton />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </>
  );
}

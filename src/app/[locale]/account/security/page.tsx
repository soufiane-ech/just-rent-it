import { ShieldAlert, ShieldCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChangePasswordForm, DisableTwoFactorForm, TwoFactorSetup } from "@/components/auth/auth-forms";
import { RevokeSessionsButton } from "@/components/account/revoke-sessions";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { hasPasswordCredential } from "@/server/services/account";

export default async function SecurityPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, tSuccess, tNav, hasPassword, sp] = await Promise.all([
    getTranslations("account.security"),
    getTranslations("success"),
    getTranslations("nav"),
    hasPasswordCredential(viewer.id),
    searchParams,
  ]);
  const doneText =
    sp.done === "password" ? tSuccess("passwordChanged") : sp.done === "twofa-on" ? tSuccess("twoFactorEnabled") : sp.done === "twofa-off" ? tSuccess("twoFactorDisabled") : null;
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {doneText ? (
        <Notice tone="success" role="status" className="mb-6" title={doneText}>
          {sp.done === "twofa-on" && viewer.role === "admin" ? (
            <ButtonLink href="/admin" variant="secondary" size="sm" className="mt-2">{tNav("admin")}</ButtonLink>
          ) : null}
        </Notice>
      ) : null}
      {sp.admin2fa && viewer.role === "admin" && !viewer.twoFactorEnabled ? (
        <Notice tone="warning" className="mb-6" title={t("adminRequiredTitle")}>{t("adminRequiredBody")}</Notice>
      ) : null}
      <div className="grid gap-6">
        <Card>
          <CardHeader
            title={t("twoFactorTitle")}
            description={t("twoFactorSubtitle")}
            actions={
              viewer.twoFactorEnabled ? (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-700"><ShieldCheck className="h-4 w-4" aria-hidden />{t("enabled")}</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-warning-700"><ShieldAlert className="h-4 w-4" aria-hidden />{t("disabled")}</span>
              )
            }
          />
          <CardBody>
            {!hasPassword ? (
              <div className="grid gap-3">
                <p className="text-sm text-text-muted">{t("needPassword")}</p>
                <div><ButtonLink href="/auth/forgot-password" variant="secondary" size="sm">{t("setPassword")}</ButtonLink></div>
              </div>
            ) : viewer.twoFactorEnabled ? (
              <DisableTwoFactorForm />
            ) : (
              <TwoFactorSetup />
            )}
          </CardBody>
        </Card>
        {hasPassword ? (
          <Card>
            <CardHeader title={t("passwordTitle")} description={t("passwordSubtitle")} />
            <CardBody><ChangePasswordForm /></CardBody>
          </Card>
        ) : null}
        <Card>
          <CardHeader title={t("sessionsTitle")} description={t("sessionsSubtitle")} />
          <CardBody><RevokeSessionsButton /></CardBody>
        </Card>
      </div>
    </>
  );
}

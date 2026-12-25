import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return { title: t("resetTitle"), referrer: "no-referrer" };
}

export default async function ResetPasswordPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  setRequestLocale((await params).locale);
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const token = typeof sp.token === "string" && sp.token.length >= 10 && sp.token.length <= 500 ? sp.token : null;
  return (
    <AuthCard title={t("resetTitle")} description={token && !sp.error ? t("resetSubtitle") : undefined}>
      {!token || sp.error ? (
        <div className="grid gap-4">
          <Notice tone="danger" role="alert">{t("resetInvalid")}</Notice>
          <ButtonLink href="/auth/forgot-password">{t("requestNewLink")}</ButtonLink>
        </div>
      ) : (
        <ResetPasswordForm token={token} />
      )}
    </AuthCard>
  );
}

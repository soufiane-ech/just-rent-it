import { CheckCircle2, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { ResendVerificationForm } from "@/components/auth/auth-forms";
import { ButtonLink } from "@/components/ui/button";
import { getViewer } from "@/server/auth/session";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return { title: t("verifiedTitle") };
}

/** Landing page of the email verification link (Better Auth appends ?error=... on failure). */
export default async function VerifiedPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  setRequestLocale((await params).locale);
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const viewer = await getViewer();
  if (sp.error) {
    return (
      <AuthCard title={t("verifyFailedTitle")}>
        <XCircle className="h-10 w-10 text-danger-600" aria-hidden />
        <p className="mt-3 text-text-muted">{t("verifyFailedBody")}</p>
        <div className="mt-6">
          <ResendVerificationForm />
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t("verifiedTitle")}>
      <CheckCircle2 className="h-10 w-10 text-leaf-700" aria-hidden />
      <p className="mt-3 text-text-muted">{t("verifiedBody")}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {viewer ? (
          <>
            {viewer.accountType === "professional" ? <ButtonLink href="/pro/onboarding">{t("continueOnboarding")}</ButtonLink> : null}
            <ButtonLink href="/search" variant={viewer.accountType === "professional" ? "secondary" : "primary"}>{t("startExploring")}</ButtonLink>
          </>
        ) : (
          <ButtonLink href="/auth/sign-in">{t("signIn")}</ButtonLink>
        )}
      </div>
    </AuthCard>
  );
}

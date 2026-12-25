import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/auth-forms";
import { GoogleButton } from "@/components/auth/google-button";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/server/auth/session";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return { title: t("signUpTitle") };
}

export default async function SignUpPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  if (await getViewer()) redirect(`/${locale}/account`);
  const t = await getTranslations("auth");
  const pro = sp.type === "professional";
  return (
    <AuthCard
      title={pro ? t("signUpProTitle") : t("signUpTitle")}
      description={pro ? t("signUpProSubtitle") : t("signUpSubtitle")}
      footer={
        <>
          {t("haveAccount")}{" "}
          <Link href="/auth/sign-in" className="font-semibold text-ink-700 underline underline-offset-4">{t("signIn")}</Link>
        </>
      }
    >
      {pro ? null : <GoogleButton />}
      <SignUpForm defaultType={pro ? "professional" : "customer"} />
    </AuthCard>
  );
}

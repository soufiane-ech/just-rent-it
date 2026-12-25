import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { TwoFactorChallengeForm } from "@/components/auth/auth-forms";
import { Link } from "@/i18n/navigation";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return { title: t("twoFactorTitle") };
}

const safe = (v: unknown) => (typeof v === "string" && /^\/(?!\/)[^\\\s]*$/.test(v) ? v : undefined);

export default async function TwoFactorPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const next = safe((await searchParams).next);
  const t = await getTranslations("auth");
  return (
    <AuthCard
      title={t("twoFactorTitle")}
      description={t("twoFactorSubtitle")}
      footer={<Link href="/auth/sign-in" className="font-semibold text-ink-700 underline underline-offset-4">{t("backToSignIn")}</Link>}
    >
      <TwoFactorChallengeForm next={next} />
    </AuthCard>
  );
}

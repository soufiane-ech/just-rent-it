import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { SignInForm } from "@/components/auth/auth-forms";
import { GoogleButton } from "@/components/auth/google-button";
import { Notice } from "@/components/ui/notice";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/server/auth/session";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return { title: t("signInTitle") };
}

const safe = (v: unknown) => (typeof v === "string" && /^\/(?!\/)[^\\\s]*$/.test(v) ? v : undefined);

export default async function SignInPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const next = safe(sp.next);
  if (await getViewer()) redirect(next ?? `/${locale}/account`);
  const t = await getTranslations("auth");
  return (
    <AuthCard
      title={t("signInTitle")}
      description={t("signInSubtitle")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href={next ? { pathname: "/auth/sign-up", query: { next } } : "/auth/sign-up"} className="font-semibold text-ink-700 underline underline-offset-4">
            {t("createAccount")}
          </Link>
        </>
      }
    >
      {sp.reset ? <Notice tone="success" className="mb-4" role="status">{t("resetDone")}</Notice> : null}
      {sp.verified ? <Notice tone="success" className="mb-4" role="status">{t("emailVerified")}</Notice> : null}
      {sp.oauth ? <Notice tone="danger" className="mb-4" role="alert">{t("oauthError")}</Notice> : null}
      <GoogleButton next={next} />
      <SignInForm next={next} />
    </AuthCard>
  );
}

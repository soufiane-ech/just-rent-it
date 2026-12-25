import { BarChart3, CalendarRange, CheckCircle2, Inbox, MessageSquare, Store } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { getViewer, loadBusinessForUser } from "@/server/auth/session";
import { alternates } from "@/server/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "forBusinesses" });
  return { title: t("title"), description: t("subtitle"), alternates: alternates(locale as Locale, "/for-businesses") };
}

const FEATURES = [
  { icon: Store, k: "storefront" },
  { icon: Inbox, k: "requests" },
  { icon: CalendarRange, k: "calendar" },
  { icon: MessageSquare, k: "messages" },
  { icon: BarChart3, k: "analytics" },
  { icon: CheckCircle2, k: "verified" },
] as const;

export default async function ForBusinessesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, viewer] = await Promise.all([getTranslations("forBusinesses"), getViewer()]);
  const membership = viewer ? await loadBusinessForUser(viewer.id) : null;
  const cta = membership ? (
    <ButtonLink href="/pro" size="lg" variant="accent">{t("goToDashboard")}</ButtonLink>
  ) : viewer ? (
    <ButtonLink href="/pro/onboarding" size="lg" variant="accent">{t("createBusiness")}</ButtonLink>
  ) : (
    <ButtonLink href={{ pathname: "/auth/sign-up", query: { type: "professional" } }} size="lg" variant="accent">{t("cta")}</ButtonLink>
  );
  return (
    <>
      <section className="bg-ink-800 text-white">
        <div className="container-page py-14 sm:py-20">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">{t("title")}</h1>
          <p className="mt-4 max-w-xl text-lg text-white/80">{t("subtitle")}</p>
          <div className="mt-8">{cta}</div>
          <p className="mt-4 text-sm text-white/70">{t("freeNote")}</p>
        </div>
      </section>
      <section className="container-page py-12 sm:py-16" aria-labelledby="feat-h">
        <h2 id="feat-h" className="text-2xl font-bold">{t("featuresTitle")}</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, k }) => (
            <li key={k} className="rounded-lg border border-sand-300 bg-white p-6 shadow-card">
              <Icon className="h-6 w-6 text-clay-600" aria-hidden />
              <h3 className="mt-3 font-semibold">{t(`features.${k}.title`)}</h3>
              <p className="mt-1 text-sm text-text-muted">{t(`features.${k}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="container-page pb-8" aria-labelledby="steps-h">
        <h2 id="steps-h" className="text-2xl font-bold">{t("stepsTitle")}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-4">
          {(["account", "profile", "review", "publish"] as const).map((k, i) => (
            <li key={k} className="rounded-lg bg-sand-200/70 p-5">
              <span className="text-sm font-bold text-clay-700">{t("stepN", { n: i + 1 })}</span>
              <h3 className="mt-1 font-semibold">{t(`steps.${k}.title`)}</h3>
              <p className="mt-1 text-sm text-text-muted">{t(`steps.${k}.body`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-8">{cta}</div>
      </section>
    </>
  );
}

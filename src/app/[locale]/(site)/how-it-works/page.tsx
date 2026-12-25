import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { alternates } from "@/server/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "how" });
  return { title: t("title"), description: t("intro"), alternates: alternates(locale as Locale, "/how-it-works") };
}

const CUSTOMER = ["search", "request", "confirm", "rent", "review"] as const;
const FAQ = ["payment", "deposit", "cancel", "verified", "quote", "privacy"] as const;

export default async function HowItWorksPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("how");
  return (
    <div className="container-page max-w-4xl py-10 sm:py-14">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="mt-3 text-lg text-text-muted">{t("intro")}</p>
      <section className="mt-10" aria-labelledby="c-h">
        <h2 id="c-h" className="text-xl font-bold">{t("customersTitle")}</h2>
        <ol className="mt-5 grid gap-4">
          {CUSTOMER.map((k, i) => (
            <li key={k} className="flex gap-4 rounded-lg border border-sand-300 bg-white p-5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-800 font-bold text-white">{i + 1}</span>
              <div>
                <h3 className="font-semibold">{t(`steps.${k}.title`)}</h3>
                <p className="mt-1 text-sm text-text-muted">{t(`steps.${k}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="mt-12" aria-labelledby="faq-h">
        <h2 id="faq-h" className="text-xl font-bold">{t("faqTitle")}</h2>
        <div className="mt-5 divide-y divide-sand-200 rounded-lg border border-sand-300 bg-white">
          {FAQ.map((k) => (
            <details key={k} className="group p-5">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">{t(`faq.${k}.q`)}</summary>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">{t(`faq.${k}.a`)}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href="/search">{t("ctaExplore")}</ButtonLink>
        <ButtonLink href="/for-businesses" variant="secondary">{t("ctaPro")}</ButtonLink>
      </div>
    </div>
  );
}

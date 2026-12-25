import { AlertTriangle } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { alternates } from "@/server/seo";

const LEGAL_DOCS = ["terms", "professional-terms", "privacy", "cookies", "acceptable-use", "reporting"] as const;
type Doc = (typeof LEGAL_DOCS)[number];
const KEY: Record<Doc, string> = {
  terms: "terms",
  "professional-terms": "professionalTerms",
  privacy: "privacy",
  cookies: "cookies",
  "acceptable-use": "acceptableUse",
  reporting: "reporting",
};

type Props = { params: Promise<{ locale: string; doc: string }> };

// No generateStaticParams: the site layout reads the session cookie (header menu), so these pages
// are rendered per request. Pre-rendering them led to DYNAMIC_SERVER_USAGE errors at runtime.

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, doc } = await params;
  if (!(LEGAL_DOCS as readonly string[]).includes(doc)) return {};
  const t = await getTranslations({ locale, namespace: "legal" });
  return { title: t(`${KEY[doc as Doc]}.title` as never), alternates: alternates(locale as Locale, `/legal/${doc}`) };
}

type Section = { h: string; p: string[] };

/**
 * Legal documents. These are DRAFTS written for Moroccan context (Law 09-08 on personal data,
 * Law 31-08 on consumer protection) and MUST be reviewed by a qualified lawyer before launch.
 */
export default async function LegalPage({ params }: Props) {
  const { locale, doc } = await params;
  if (!(LEGAL_DOCS as readonly string[]).includes(doc)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("legal");
  const key = KEY[doc as Doc];
  const sections = t.raw(`${key}.sections` as never) as Section[];
  return (
    <div className="container-page grid max-w-5xl gap-10 py-10 md:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label={t("navLabel")} className="md:sticky md:top-20 md:self-start">
        <ul className="grid gap-1 text-sm">
          {LEGAL_DOCS.map((d) => (
            <li key={d}>
              <Link href={`/legal/${d}`} aria-current={d === doc ? "page" : undefined} className="block rounded-md px-3 py-2 hover:bg-sand-200 aria-[current=page]:bg-ink-50 aria-[current=page]:font-semibold aria-[current=page]:text-ink-800">
                {t(`${KEY[d]}.title` as never)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article className="min-w-0">
        <p className="mb-6 flex items-start gap-2 rounded-md border border-warning-700/25 bg-warning-50 p-3 text-sm text-text">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-700" aria-hidden />
          {t("draftNotice")}
        </p>
        <h1 className="text-3xl font-bold">{t(`${key}.title` as never)}</h1>
        <p className="mt-2 text-sm text-text-muted">{t("lastUpdated")}</p>
        <div className="mt-8 space-y-8">
          {sections.map((s, i) => (
            <section key={i}>
              <h2 className="text-lg font-bold">{s.h}</h2>
              {s.p.map((para, j) => (
                <p key={j} className="mt-2 leading-relaxed text-text">{para}</p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}

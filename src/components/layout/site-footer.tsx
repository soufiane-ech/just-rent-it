import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { type Locale, pickLocalized } from "@/i18n/config";
import { getCategoryTree } from "@/server/services/catalog";
import { Logo } from "../brand/logo";

export async function SiteFooter() {
  const t = await getTranslations("footer");
  const locale = (await getLocale()) as Locale;
  const tree = await getCategoryTree();
  const year = new Date().getFullYear();
  const col = "space-y-2.5 text-sm";
  const link = "text-white/75 hover:text-white hover:underline underline-offset-4";
  return (
    <footer className="mt-20 bg-ink-900 text-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Logo inverted />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">{t("tagline")}</p>
        </div>
        <nav aria-labelledby="footer-categories">
          <h2 id="footer-categories" className="mb-4 text-sm font-bold uppercase tracking-wide text-white/60">{t("categories")}</h2>
          <ul className={col}>
            {tree.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link href={`/categories/${c.slug}`} className={link}>{pickLocalized(c, "name", locale)}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-labelledby="footer-platform">
          <h2 id="footer-platform" className="mb-4 text-sm font-bold uppercase tracking-wide text-white/60">{t("platform")}</h2>
          <ul className={col}>
            <li><Link href="/how-it-works" className={link}>{t("howItWorks")}</Link></li>
            <li><Link href="/for-businesses" className={link}>{t("forBusinesses")}</Link></li>
            <li><Link href="/search" className={link}>{t("explore")}</Link></li>
            <li><Link href="/legal/reporting" className={link}>{t("reportContent")}</Link></li>
          </ul>
        </nav>
        <nav aria-labelledby="footer-legal">
          <h2 id="footer-legal" className="mb-4 text-sm font-bold uppercase tracking-wide text-white/60">{t("legal")}</h2>
          <ul className={col}>
            <li><Link href="/legal/terms" className={link}>{t("terms")}</Link></li>
            <li><Link href="/legal/professional-terms" className={link}>{t("proTerms")}</Link></li>
            <li><Link href="/legal/privacy" className={link}>{t("privacy")}</Link></li>
            <li><Link href="/legal/cookies" className={link}>{t("cookies")}</Link></li>
            <li><Link href="/legal/acceptable-use" className={link}>{t("acceptableUse")}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Just Rent It. {t("rights")}</p>
          <p>{t("intermediary")}</p>
        </div>
      </div>
    </footer>
  );
}

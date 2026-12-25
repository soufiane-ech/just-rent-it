import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Instrument_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { directionOf, type Locale } from "@/i18n/config";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/cn";
import "../globals.css";

const latin = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-latin", display: "swap" });
const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic-face",
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  themeColor: "#0F4C45",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return {
    metadataBase: new URL(base),
    title: { default: t("defaultTitle"), template: `%s · Just Rent It` },
    description: t("defaultDescription"),
    applicationName: "Just Rent It",
    openGraph: { siteName: "Just Rent It", type: "website", locale: locale === "ar" ? "ar_MA" : locale === "en" ? "en_GB" : "fr_MA" },
    twitter: { card: "summary_large_image" },
    icons: { icon: "/icon.png", apple: "/apple-icon.png" },
    formatDetection: { telephone: false },
  };
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "common" });
  return (
    <html lang={locale} dir={directionOf(locale as Locale)} className={cn(latin.variable, arabic.variable)}>
      <body className="min-h-dvh antialiased">
        <a href="#main" className="sr-only z-50 rounded-md bg-ink-800 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

import "server-only";
import type { Metadata } from "next";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { env } from "./env";

export function absoluteUrl(path: string) {
  return `${env().APP_URL}${path}`;
}

/**
 * Canonical URL + hreflang alternates for a locale-independent path (e.g. "/products/x").
 * `x-default` points to the French version (default market language).
 */
export function alternates(locale: Locale, path: string): Metadata["alternates"] {
  const clean = path === "/" ? "" : path;
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l === "ar" ? "ar-MA" : l === "fr" ? "fr-MA" : "en"] = absoluteUrl(`/${l}${clean}`);
  languages["x-default"] = absoluteUrl(`/${defaultLocale}${clean}`);
  return { canonical: absoluteUrl(`/${locale}${clean}`), languages };
}

export const NOINDEX: Metadata["robots"] = { index: false, follow: false };

/** Serialises JSON-LD safely inside a <script> tag (prevents `</script>` injection). */
export function jsonLd(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}

export const locales = ["fr", "ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

export function directionOf(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** BCP 47 tags used for Intl formatting (Moroccan conventions). */
export const intlLocale: Record<Locale, string> = {
  fr: "fr-MA",
  ar: "ar-MA",
  en: "en-GB",
};

/** Picks the localised column of a `{ nameFr, nameAr, nameEn }`-style record. */
export function pickLocalized<T extends Record<string, unknown>>(
  record: T,
  base: string,
  locale: Locale,
): string {
  const suffix = locale === "fr" ? "Fr" : locale === "ar" ? "Ar" : "En";
  const value = record[`${base}${suffix}`] ?? record[`${base}Fr`];
  return typeof value === "string" ? value : "";
}

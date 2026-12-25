import type { Locale } from "./config";

/** Loads a locale dictionary. Dictionaries are code-split per locale. */
export async function loadMessages(locale: Locale) {
  switch (locale) {
    case "ar":
      return (await import("../../messages/ar.json")).default;
    case "en":
      return (await import("../../messages/en.json")).default;
    default:
      return (await import("../../messages/fr.json")).default;
  }
}

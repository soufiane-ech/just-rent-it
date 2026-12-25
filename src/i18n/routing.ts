import { defineRouting } from "next-intl/routing";
import { defaultLocale, locales } from "./config";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
  // Persist the chosen language (first-party cookie, no tracking purpose).
  localeCookie: { name: "JRI_LOCALE", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" },
});

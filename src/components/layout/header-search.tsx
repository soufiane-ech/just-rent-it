"use client";

import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

/** Compact keyword search. Plain GET form: works without JavaScript and produces shareable URLs. */
export function HeaderSearch() {
  const locale = useLocale();
  const t = useTranslations("search");
  const params = useSearchParams();
  return (
    <form action={`/${locale}/search`} method="get" role="search" className="relative">
      <label htmlFor="header-q" className="sr-only">{t("keywordLabel")}</label>
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" aria-hidden />
      <input
        id="header-q"
        name="q"
        type="search"
        defaultValue={params.get("q") ?? ""}
        maxLength={100}
        placeholder={t("keywordPlaceholder")}
        className="h-10 w-full rounded-full border border-sand-300 bg-sand-100 ps-9 pe-4 text-sm placeholder:text-text-subtle focus:border-ink-700 focus:bg-white"
      />
    </form>
  );
}

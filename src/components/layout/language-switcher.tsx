"use client";

import { Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { locales } from "@/i18n/config";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

const LABELS: Record<string, string> = { fr: "Français", ar: "العربية", en: "English" };

/** Switches interface language while keeping the current page and filters. */
export function LanguageSwitcher({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams();
  const t = useTranslations("common");
  const query = Object.fromEntries(search.entries());
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          "inline-flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold",
          tone === "dark" ? "text-white hover:bg-white/10" : "text-text hover:bg-sand-200",
          className,
        )}
        aria-label={t("changeLanguage")}
      >
        <Globe className="h-4 w-4" aria-hidden />
        <span className="uppercase">{locale}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-40 rounded-md border border-sand-300 bg-white p-1 shadow-raised">
          {locales.map((l) => (
            <DropdownMenu.Item key={l} asChild>
              <Link
                href={{ pathname, query } as never}
                locale={l}
                lang={l}
                aria-current={l === locale ? "true" : undefined}
                className={cn(
                  "flex items-center justify-between gap-4 rounded px-3 py-2 text-sm outline-none data-[highlighted]:bg-ink-50",
                  l === locale && "font-semibold text-ink-800",
                )}
              >
                {LABELS[l]}
                <span className="text-xs uppercase text-text-subtle">{l}</span>
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

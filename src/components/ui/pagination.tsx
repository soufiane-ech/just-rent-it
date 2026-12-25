import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/** Accessible page navigation that preserves the current query string. */
export function Pagination({ page, pageCount, pathname, query }: { page: number; pageCount: number; pathname: string; query: Record<string, string> }) {
  const t = useTranslations("common");
  if (pageCount <= 1) return null;
  const href = (p: number) => ({ pathname, query: { ...query, page: String(p) } });
  const pages = Array.from(new Set([1, page - 1, page, page + 1, pageCount].filter((p) => p >= 1 && p <= pageCount))).sort((a, b) => a - b);
  const item = "grid h-10 min-w-10 place-items-center rounded-md px-3 text-sm font-semibold";
  return (
    <nav aria-label={t("pagination")} className="mt-8 flex items-center justify-center gap-1">
      {page > 1 ? (
        <Link href={href(page - 1) as never} className={cn(item, "border border-sand-300 bg-white hover:border-ink-700")} rel="prev">
          <ChevronLeft className="rtl-flip h-4 w-4" aria-hidden />
          <span className="sr-only">{t("previous")}</span>
        </Link>
      ) : null}
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - pages[i - 1]! > 1 ? <span className="px-1 text-text-subtle" aria-hidden>…</span> : null}
          {p === page ? (
            <span aria-current="page" className={cn(item, "bg-ink-800 text-white")}>{p}</span>
          ) : (
            <Link href={href(p) as never} className={cn(item, "border border-sand-300 bg-white hover:border-ink-700")}>{p}</Link>
          )}
        </span>
      ))}
      {page < pageCount ? (
        <Link href={href(page + 1) as never} className={cn(item, "border border-sand-300 bg-white hover:border-ink-700")} rel="next">
          <ChevronRight className="rtl-flip h-4 w-4" aria-hidden />
          <span className="sr-only">{t("next")}</span>
        </Link>
      ) : null}
    </nav>
  );
}

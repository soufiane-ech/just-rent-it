import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function SimplePager({ page, hasMore, pathname, query }: { page: number; hasMore: boolean; pathname: string; query: Record<string, string> }) {
  const t = useTranslations("common");
  if (page <= 1 && !hasMore) return null;
  const cls = "rounded-md border border-sand-300 bg-white px-3 py-1.5 text-sm font-semibold hover:border-ink-700";
  return (
    <nav aria-label={t("pagination")} className="mt-4 flex justify-between">
      {page > 1 ? <Link href={{ pathname, query: { ...query, page: String(page - 1) } } as never} className={cls}>{t("previous")}</Link> : <span />}
      {hasMore ? <Link href={{ pathname, query: { ...query, page: String(page + 1) } } as never} className={cls}>{t("next")}</Link> : null}
    </nav>
  );
}

export function pageOf(v: string | undefined) {
  return Math.min(1000, Math.max(1, Number.parseInt(v ?? "1", 10) || 1));
}

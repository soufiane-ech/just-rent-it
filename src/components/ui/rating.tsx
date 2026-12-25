import { Star } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/** Rating summary. Shows nothing (not "0 stars") when there are no reviews yet. */
export function RatingSummary({ avg, count, className, size = "sm" }: { avg: string | number | null; count: number; className?: string; size?: "sm" | "md" }) {
  const t = useTranslations("reviews");
  const format = useFormatter();
  if (!count || avg === null) return <span className={cn("text-xs text-text-subtle", className)}>{t("noReviewsYet")}</span>;
  const value = Number(avg);
  return (
    <span className={cn("inline-flex items-center gap-1", size === "md" ? "text-base" : "text-sm", className)}>
      <Star className={cn("fill-clay-500 text-clay-500", size === "md" ? "h-5 w-5" : "h-4 w-4")} aria-hidden />
      <span className="font-semibold">{format.number(value, { maximumFractionDigits: 1, minimumFractionDigits: 1 })}</span>
      <span className="text-text-muted">({t("count", { count })})</span>
      <span className="sr-only">{t("outOfFive", { value: format.number(value, { maximumFractionDigits: 1 }) })}</span>
    </span>
  );
}

export function Stars({ value, className }: { value: number; className?: string }) {
  const t = useTranslations("reviews");
  return (
    <span className={cn("inline-flex", className)} role="img" aria-label={t("outOfFive", { value })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("h-4 w-4", i <= value ? "fill-clay-500 text-clay-500" : "text-sand-400")} aria-hidden />
      ))}
    </span>
  );
}

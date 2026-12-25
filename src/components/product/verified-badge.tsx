import { BadgeCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export function VerifiedBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useTranslations("business");
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold text-leaf-700", className)} title={t("verifiedHint")}>
      <BadgeCheck className="h-4 w-4" aria-hidden />
      {compact ? <span className="sr-only">{t("verified")}</span> : t("verified")}
    </span>
  );
}

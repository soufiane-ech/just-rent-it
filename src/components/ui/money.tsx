import { useFormatter, useTranslations } from "next-intl";

/** Formats integer centimes as MAD for display (conversion happens only at the display edge). */
export function Money({ cents, className }: { cents: number; className?: string }) {
  const format = useFormatter();
  return <span className={className}>{format.number(cents / 100, "mad")}</span>;
}

export function PriceTag({
  cents,
  unit,
  pricingMode,
  className,
  from = false,
}: {
  cents: number | null;
  unit: "hour" | "day" | "week" | null;
  pricingMode: "priced" | "quote";
  className?: string;
  from?: boolean;
}) {
  const t = useTranslations("pricing");
  const format = useFormatter();
  if (pricingMode === "quote" || cents === null || !unit) {
    return <span className={className}>{t("onQuote")}</span>;
  }
  return (
    <span className={className}>
      {from ? <span className="text-xs font-normal text-text-muted">{t("from")} </span> : null}
      <span className="font-bold">{format.number(cents / 100, "mad")}</span>
      <span className="text-sm font-normal text-text-muted"> / {t(`unit.${unit}`)}</span>
    </span>
  );
}

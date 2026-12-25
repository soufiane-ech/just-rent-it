import { useTranslations } from "next-intl";
import { DateRange, DateTime } from "../ui/date-range";
import { Money } from "../ui/money";
import { StatusBadge } from "../ui/status-badge";

export type QuoteData = {
  id: string;
  reference: string;
  status: string;
  startsAt: Date;
  endsAt: Date;
  totalCents: number;
  conditions: string | null;
  expiresAt: Date;
  createdAt: Date;
  items: { id: string; kind: "product" | "fee"; label: string; quantity: number; amountCents: number }[];
};

export function QuoteView({ quote, actions }: { quote: QuoteData; actions?: React.ReactNode }) {
  const t = useTranslations("quotes");
  return (
    <div className="rounded-lg border border-sand-300 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-200 px-4 py-3">
        <p className="font-semibold">
          {t("quote")} <span dir="ltr" className="text-text-muted">{quote.reference}</span>
        </p>
        <StatusBadge kind="quote" status={quote.status} />
      </div>
      <div className="px-4 py-3 text-sm">
        <p><DateRange start={quote.startsAt} end={quote.endsAt} /></p>
        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">{t("lines")}</caption>
          <thead className="text-start text-xs text-text-muted">
            <tr>
              <th scope="col" className="py-1 text-start font-medium">{t("item")}</th>
              <th scope="col" className="py-1 text-end font-medium">{t("qty")}</th>
              <th scope="col" className="py-1 text-end font-medium">{t("amount")}</th>
            </tr>
          </thead>
          <tbody>
            {quote.items.map((i) => (
              <tr key={i.id} className="border-t border-sand-200">
                <td className="py-1.5">{i.kind === "fee" ? `${t("fee")}: ${i.label}` : i.label}</td>
                <td className="py-1.5 text-end">{i.quantity}</td>
                <td className="py-1.5 text-end"><Money cents={i.amountCents} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-sand-300 font-bold">
              <th scope="row" colSpan={2} className="py-2 text-start">{t("total")}</th>
              <td className="py-2 text-end"><Money cents={quote.totalCents} /></td>
            </tr>
          </tfoot>
        </table>
        {quote.conditions ? (
          <div className="mt-3">
            <p className="text-xs font-semibold text-text-muted">{t("conditions")}</p>
            <p className="mt-1 whitespace-pre-line">{quote.conditions}</p>
          </div>
        ) : null}
        <p className="mt-3 text-xs text-text-muted">
          {quote.status === "sent" ? <>{t("validUntil")} <DateTime value={quote.expiresAt} /></> : <>{t("sentOn")} <DateTime value={quote.createdAt} /></>}
        </p>
        {actions ? <div className="mt-4 flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}

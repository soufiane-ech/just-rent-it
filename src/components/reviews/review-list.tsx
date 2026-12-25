import { MessageSquareQuote } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Stars } from "../ui/rating";

export type PublicReview = {
  id: string;
  rating: number;
  body: string | null;
  createdAt: Date;
  businessResponse: string | null;
  businessRespondedAt: Date | null;
  author: string | null;
};

/** Reviews come only from completed reservations (enforced server-side). */
export function ReviewList({ reviews, businessName }: { reviews: PublicReview[]; businessName: string }) {
  const t = useTranslations("reviews");
  const format = useFormatter();
  if (!reviews.length) return <p className="mt-3 text-sm text-text-muted">{t("empty")}</p>;
  return (
    <ul className="mt-4 divide-y divide-sand-200">
      {reviews.map((r) => (
        <li key={r.id} className="py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Stars value={r.rating} />
            <span className="text-sm font-semibold">{r.author ?? t("formerCustomer")}</span>
            <span className="text-xs text-text-subtle">{format.dateTime(r.createdAt, { dateStyle: "medium" })}</span>
            <span className="text-xs text-leaf-700">{t("verifiedRental")}</span>
          </div>
          {r.body ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{r.body}</p> : null}
          {r.businessResponse ? (
            <div className="mt-3 rounded-md bg-sand-100 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-semibold">
                <MessageSquareQuote className="h-4 w-4" aria-hidden />
                {t("responseFrom", { name: businessName })}
              </p>
              <p className="mt-1 whitespace-pre-line text-text-muted">{r.businessResponse}</p>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

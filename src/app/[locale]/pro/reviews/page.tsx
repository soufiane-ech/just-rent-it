import { Star } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReviewResponseForm } from "@/components/pro/review-response-form";
import { ReportDialog } from "@/components/report-dialog";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import { RatingSummary, Stars } from "@/components/ui/rating";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { requireBusinessPage } from "@/server/auth/session";
import { listBusinessReviews } from "@/server/services/reviews";

export default async function ProReviewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("pro.reviews"), listBusinessReviews(ctx)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} actions={<RatingSummary avg={ctx.business.ratingAvg} count={ctx.business.ratingCount} size="md" />} />
      {items.length ? (
        <ul className="grid gap-3">
          {items.map(({ review: r, customerName, reference }) => (
            <li key={r.id} className="rounded-lg border border-sand-300 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <Stars value={r.rating} />
                  <span className="text-sm font-semibold">{customerName ?? t("formerCustomer")}</span>
                  <span className="text-xs text-text-subtle"><DateTime value={r.createdAt} dateOnly /> · <span dir="ltr">{reference}</span></span>
                </div>
                {r.status !== "published" ? <StatusBadge kind="review" status={r.status} /> : null}
              </div>
              {r.body ? <p className="mt-2 whitespace-pre-line text-sm">{r.body}</p> : null}
              {r.businessResponse ? (
                <p className="mt-3 rounded-md bg-sand-100 p-3 text-sm"><strong>{t("yourResponse")}:</strong> {r.businessResponse}</p>
              ) : r.status === "published" ? (
                <ReviewResponseForm reviewId={r.id} />
              ) : null}
              <div className="mt-3">
                <ReportDialog targetType="review" targetId={r.id} label={t("report")} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Star} title={t("emptyTitle")} description={t("emptyBody")} />
      )}
    </>
  );
}

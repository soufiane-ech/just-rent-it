import { ArrowLeft, MapPin, MessageSquare, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cancelReservationAction } from "@/app/[locale]/account/actions";
import { RecordAction } from "@/components/account/action-buttons";
import { ReportDialog } from "@/components/report-dialog";
import { ReviewForm } from "@/components/reviews/review-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateRange, DateTime } from "@/components/ui/date-range";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { Stars } from "@/components/ui/rating";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireViewer } from "@/server/auth/session";
import { getReservationFor } from "@/server/services/reservations";
import { isWithinReviewWindow } from "@/domain/reviews";
import { uuidSchema } from "@/server/validation";

export default async function CustomerReservationPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const viewer = await requireViewer(locale as Locale);
  const [t, data, sp] = await Promise.all([getTranslations("reservations"), getReservationFor(viewer, id, "customer"), searchParams]);
  if (!data) notFound();
  const r = data.reservation;
  const canReview =
    r.status === "completed" && !data.review && isWithinReviewWindow(r.completedAt);
  return (
    <>
      <PageHeader
        back={<Link href="/account/reservations" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={t("reservationN", { reference: r.reference })}
        description={data.businessName}
        actions={<StatusBadge kind="reservation" status={r.status} />}
      />
      {sp.confirmed ? <Notice tone="success" className="mb-6" title={t("confirmedTitle")}>{t("confirmedBody")}</Notice> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardBody>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-text-muted">{t("period")}</dt><dd className="font-medium"><DateRange start={r.startsAt} end={r.endsAt} /></dd></div>
                {r.totalCents !== null ? <div><dt className="text-text-muted">{t("agreedTotal")}</dt><dd className="font-medium"><Money cents={r.totalCents} /></dd></div> : null}
                {r.fulfillment ? <div><dt className="text-text-muted">{t("fulfillment")}</dt><dd className="font-medium">{t(`fulfillmentOptions.${r.fulfillment}`)}</dd></div> : null}
                {r.handedOverAt ? <div><dt className="text-text-muted">{t("handedOverAt")}</dt><dd className="font-medium"><DateTime value={r.handedOverAt} /></dd></div> : null}
                {r.returnedAt ? <div><dt className="text-text-muted">{t("returnedAt")}</dt><dd className="font-medium"><DateTime value={r.returnedAt} /></dd></div> : null}
                {r.cancelledAt ? <div><dt className="text-text-muted">{t("cancelledAt")}</dt><dd className="font-medium"><DateTime value={r.cancelledAt} /></dd></div> : null}
              </dl>
              {r.cancellationReason ? <p className="mt-3 text-sm text-text-muted">{t("reason")}: {r.cancellationReason}</p> : null}
              <ul className="mt-4 divide-y divide-sand-200 border-t border-sand-200 text-sm">
                {data.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-4 py-2">
                    <span>{i.quantity} × {i.productTitleSnapshot}</span>
                    {i.amountCents !== null ? <Money cents={i.amountCents} /> : null}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-text-muted">{t("paymentNote")}</p>
            </CardBody>
          </Card>
          {canReview ? (
            <Card>
              <CardHeader title={t("leaveReview")} description={t("leaveReviewHint")} />
              <CardBody><ReviewForm reservationId={r.id} /></CardBody>
            </Card>
          ) : null}
          {data.review ? (
            <Card>
              <CardHeader title={t("yourReview")} />
              <CardBody>
                <Stars value={data.review.rating} />
                {data.review.body ? <p className="mt-2 whitespace-pre-line text-sm">{data.review.body}</p> : null}
                {data.review.businessResponse ? (
                  <p className="mt-3 rounded-md bg-sand-100 p-3 text-sm"><strong>{data.businessName}:</strong> {data.review.businessResponse}</p>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
        </div>
        <aside className="grid content-start gap-3">
          <Card className="p-4 text-sm">
            <p className="font-semibold">{data.businessName}</p>
            {data.businessAddress ? <p className="mt-2 flex gap-2 text-text-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{data.businessAddress}</p> : null}
            {data.businessPhone ? <a href={`tel:${data.businessPhone}`} className="mt-2 flex items-center gap-2 underline" dir="ltr"><Phone className="h-4 w-4" aria-hidden />{data.businessPhone}</a> : null}
          </Card>
          {data.conversationId ? (
            <ButtonLink href={`/account/messages/${data.conversationId}`} variant="secondary" className="w-full">
              <MessageSquare className="h-4 w-4" aria-hidden />
              {t("openConversation")}
            </ButtonLink>
          ) : null}
          {r.status === "confirmed" ? (
            <Card className="p-4">
              <RecordAction action={cancelReservationAction} id={r.id} label={t("cancel")} variant="danger" confirm={t("cancelConfirm")} withReason reasonLabel={t("cancelReason")} />
            </Card>
          ) : null}
          <ReportDialog targetType="business" targetId={r.businessId} label={t("reportBusiness")} />
        </aside>
      </div>
    </>
  );
}

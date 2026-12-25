import { ArrowLeft, Mail, MessageSquare, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ReservationActions } from "@/components/pro/reservation-actions";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateRange, DateTime } from "@/components/ui/date-range";
import { Money } from "@/components/ui/money";
import { Stars } from "@/components/ui/rating";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { getReservationFor } from "@/server/services/reservations";
import { uuidSchema } from "@/server/validation";

export default async function ProReservationPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, data] = await Promise.all([getTranslations("pro.reservations"), getReservationFor(ctx.viewer, id, "business", ctx.business.id)]);
  if (!data) notFound();
  const r = data.reservation;
  return (
    <>
      <PageHeader
        back={<Link href="/pro/reservations" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={t("reservationN", { reference: r.reference })}
        description={data.customerName ?? t("deletedCustomer")}
        actions={<StatusBadge kind="reservation" status={r.status} />}
      />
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
            </CardBody>
          </Card>
          {ctx.can.manageReservations && (r.status === "confirmed" || r.status === "in_progress") ? (
            <Card>
              <CardHeader title={t("actionsTitle")} description={t("actionsHint")} />
              <CardBody><ReservationActions id={r.id} status={r.status} /></CardBody>
            </Card>
          ) : null}
          {data.review ? (
            <Card>
              <CardHeader title={t("customerReview")} />
              <CardBody>
                <Stars value={data.review.rating} />
                {data.review.body ? <p className="mt-2 whitespace-pre-line text-sm">{data.review.body}</p> : null}
                <Link href="/pro/reviews" className="mt-3 inline-block text-sm font-semibold text-ink-700 underline">{t("manageReviews")}</Link>
              </CardBody>
            </Card>
          ) : null}
        </div>
        <aside className="grid content-start gap-3">
          <Card className="p-4 text-sm">
            <p className="font-semibold">{t("customerContact")}</p>
            <p className="mt-2">{data.customerName ?? t("deletedCustomer")}</p>
            {data.customerPhone ? <a href={`tel:${data.customerPhone}`} className="mt-2 flex items-center gap-2 underline" dir="ltr"><Phone className="h-4 w-4" aria-hidden />{data.customerPhone}</a> : null}
            {data.customerEmail ? <a href={`mailto:${data.customerEmail}`} className="mt-2 flex items-center gap-2 break-all underline"><Mail className="h-4 w-4 shrink-0" aria-hidden />{data.customerEmail}</a> : null}
            <p className="mt-3 text-xs text-text-muted">{t("contactPrivacy")}</p>
          </Card>
          {data.conversationId ? (
            <ButtonLink href={`/pro/messages/${data.conversationId}`} variant="secondary" className="w-full">
              <MessageSquare className="h-4 w-4" aria-hidden />
              {t("openConversation")}
            </ButtonLink>
          ) : null}
          {r.requestId ? <ButtonLink href={`/pro/requests/${r.requestId}`} variant="ghost" className="w-full">{t("viewRequest")}</ButtonLink> : null}
        </aside>
      </div>
    </>
  );
}

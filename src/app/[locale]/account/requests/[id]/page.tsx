import { ArrowLeft, MessageSquare } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { acceptQuoteAction, cancelRequestAction, declineQuoteAction } from "@/app/[locale]/account/actions";
import { RecordAction } from "@/components/account/action-buttons";
import { QuoteView } from "@/components/rentals/quote-view";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, PageHeader } from "@/components/ui/card";
import { DateRange, DateTime } from "@/components/ui/date-range";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireViewer } from "@/server/auth/session";
import { getRequestFor } from "@/server/services/requests";
import { uuidSchema } from "@/server/validation";

export default async function CustomerRequestPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const viewer = await requireViewer(locale as Locale);
  const [t, data, sp] = await Promise.all([getTranslations("requests"), getRequestFor(viewer, id, "customer"), searchParams]);
  if (!data) notFound();
  const r = data.request;
  const cancellable = ["pending", "info_requested", "quoted"].includes(r.status);
  return (
    <>
      <PageHeader
        back={<Link href="/account/requests" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={r.productTitleSnapshot}
        description={<>{data.businessName} · <span dir="ltr">{r.reference}</span></>}
        actions={<StatusBadge kind="request" status={r.status} />}
      />
      {sp.created ? <Notice tone="success" className="mb-6" title={t("createdTitle")}>{t("createdBody")}</Notice> : null}
      {r.status === "info_requested" ? <Notice tone="warning" className="mb-6" title={t("infoRequestedTitle")}>{t("infoRequestedBody")}</Notice> : null}
      {data.reservation ? (
        <Notice tone="success" className="mb-6" title={t("reservationCreated")}>
          <Link href={`/account/reservations/${data.reservation.id}`}>{t("viewReservation")}</Link>
        </Notice>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardBody>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-text-muted">{t("typeLabel")}</dt><dd className="font-medium">{t(`type.${r.type}`)}</dd></div>
                <div><dt className="text-text-muted">{t("period")}</dt><dd className="font-medium"><DateRange start={r.startsAt} end={r.endsAt} /></dd></div>
                <div><dt className="text-text-muted">{t("quantity")}</dt><dd className="font-medium">{r.quantity}</dd></div>
                {r.fulfillment ? <div><dt className="text-text-muted">{t("fulfillment")}</dt><dd className="font-medium">{t(`fulfillmentOptions.${r.fulfillment}`)}</dd></div> : null}
                {r.estimatedTotalCents !== null ? (
                  <div><dt className="text-text-muted">{t("estimate")}</dt><dd className="font-medium"><Money cents={r.estimatedTotalCents} /> <span className="text-xs text-text-muted">({t("estimateNote")})</span></dd></div>
                ) : null}
                <div><dt className="text-text-muted">{t("sentOn")}</dt><dd className="font-medium"><DateTime value={r.createdAt} /></dd></div>
                {["pending", "info_requested", "quoted"].includes(r.status) ? (
                  <div><dt className="text-text-muted">{t("expiresAt")}</dt><dd className="font-medium"><DateTime value={r.expiresAt} /></dd></div>
                ) : null}
              </dl>
              {r.message ? (
                <div className="mt-4 rounded-md bg-sand-100 p-3 text-sm">
                  <p className="text-xs font-semibold text-text-muted">{t("yourMessage")}</p>
                  <p className="mt-1 whitespace-pre-line">{r.message}</p>
                </div>
              ) : null}
              {r.businessNote ? (
                <div className="mt-3 rounded-md bg-info-50 p-3 text-sm">
                  <p className="text-xs font-semibold text-text-muted">{t("businessNote")}</p>
                  <p className="mt-1 whitespace-pre-line">{r.businessNote}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
          {data.quotes.length ? (
            <section aria-labelledby="quotes-h" className="grid gap-3">
              <h2 id="quotes-h" className="text-lg font-bold">{t("quotes")}</h2>
              {data.quotes.map((q) => (
                <QuoteView
                  key={q.id}
                  quote={q}
                  actions={
                    q.status === "sent" ? (
                      <>
                        <RecordAction action={acceptQuoteAction} id={q.id} label={t("acceptQuote")} variant="primary" confirm={t("acceptConfirm")} />
                        <RecordAction action={declineQuoteAction} id={q.id} label={t("declineQuote")} variant="secondary" confirm={t("declineConfirm")} />
                      </>
                    ) : null
                  }
                />
              ))}
            </section>
          ) : null}
        </div>
        <aside className="grid content-start gap-3">
          {data.conversationId ? (
            <ButtonLink href={`/account/messages/${data.conversationId}`} variant="secondary" className="w-full">
              <MessageSquare className="h-4 w-4" aria-hidden />
              {t("openConversation")}
            </ButtonLink>
          ) : null}
          {data.productStatus === "published" ? (
            <ButtonLink href={`/products/${data.productSlug}`} variant="ghost" className="w-full">{t("viewListing")}</ButtonLink>
          ) : null}
          {cancellable ? (
            <Card className="p-4">
              <RecordAction action={cancelRequestAction} id={r.id} label={t("cancelRequest")} variant="danger" confirm={t("cancelConfirm")} />
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}

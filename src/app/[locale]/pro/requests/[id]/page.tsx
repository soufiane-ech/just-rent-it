import { ArrowLeft, MessageSquare } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { withdrawQuoteAction } from "@/app/[locale]/pro/actions";
import { RecordAction } from "@/components/account/action-buttons";
import { QuoteForm, RespondForm } from "@/components/pro/request-response";
import { QuoteView } from "@/components/rentals/quote-view";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateRange, DateTime } from "@/components/ui/date-range";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { centsToDecimalString } from "@/domain/money";
import { requestMachine, type RequestStatus } from "@/domain/state-machines";
import { utcToZonedLocalInput } from "@/domain/time";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { listBusinessProducts } from "@/server/services/products";
import { getRequestFor } from "@/server/services/requests";
import { availableUnits } from "@/server/services/availability";
import { db } from "@/server/db";
import { uuidSchema } from "@/server/validation";

export default async function ProRequestPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, data] = await Promise.all([getTranslations("pro.requests"), getRequestFor(ctx.viewer, id, "business", ctx.business.id)]);
  if (!data) notFound();
  const r = data.request;
  const status = r.status as RequestStatus;
  const targets = requestMachine.targets(status, "business");
  const canRespond = ctx.can.respondToRequests && targets.length > 0 && Boolean(r.customerId);
  const [products, units] = await Promise.all([
    canRespond ? listBusinessProducts(ctx, "published") : Promise.resolve([]),
    availableUnits(db, r.productId, r.startsAt, r.endsAt),
  ]);
  const enough = (units?.available ?? 0) >= r.quantity;
  const openQuote = data.quotes.find((q) => q.status === "sent");
  return (
    <>
      <PageHeader
        back={<Link href="/pro/requests" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={r.productTitleSnapshot}
        description={<>{data.customerName ?? t("deletedCustomer")} · <span dir="ltr">{r.reference}</span></>}
        actions={<StatusBadge kind="request" status={r.status} />}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardBody>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-text-muted">{t("typeLabel")}</dt><dd className="font-medium">{t(`type.${r.type}`)}</dd></div>
                <div><dt className="text-text-muted">{t("period")}</dt><dd className="font-medium"><DateRange start={r.startsAt} end={r.endsAt} /></dd></div>
                <div><dt className="text-text-muted">{t("quantity")}</dt><dd className="font-medium">{r.quantity}</dd></div>
                <div>
                  <dt className="text-text-muted">{t("availability")}</dt>
                  <dd className={enough ? "font-medium text-leaf-700" : "font-medium text-danger-700"}>
                    {enough ? t("availableUnits", { count: units?.available ?? 0 }) : t("notEnough", { count: units?.available ?? 0 })}
                  </dd>
                </div>
                {r.fulfillment ? <div><dt className="text-text-muted">{t("fulfillment")}</dt><dd className="font-medium">{t(`fulfillmentOptions.${r.fulfillment}`)}</dd></div> : null}
                {r.estimatedTotalCents !== null ? <div><dt className="text-text-muted">{t("estimate")}</dt><dd className="font-medium"><Money cents={r.estimatedTotalCents} /></dd></div> : null}
                <div><dt className="text-text-muted">{t("receivedOn")}</dt><dd className="font-medium"><DateTime value={r.createdAt} /></dd></div>
                <div><dt className="text-text-muted">{t("expiresAt")}</dt><dd className="font-medium"><DateTime value={r.expiresAt} /></dd></div>
              </dl>
              {r.message ? (
                <div className="mt-4 rounded-md bg-sand-100 p-3 text-sm">
                  <p className="text-xs font-semibold text-text-muted">{t("customerMessage")}</p>
                  <p className="mt-1 whitespace-pre-line">{r.message}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>
          {canRespond ? (
            <Card>
              <CardHeader title={t("respondTitle")} description={r.type === "quote" ? t("respondQuoteHint") : t("respondHint")} />
              <CardBody>
                {!enough ? <Notice tone="warning" className="mb-4">{t("notEnoughHint")}</Notice> : null}
                <RespondForm requestId={r.id} canAccept={targets.includes("confirmed") && enough && r.type === "reservation" && data.pricingMode === "priced"} />
              </CardBody>
            </Card>
          ) : null}
          {canRespond && targets.includes("quoted") && products.length ? (
            <Card>
              <CardHeader title={openQuote ? t("reviseQuote") : t("sendQuote")} description={t("quoteHint")} />
              <CardBody>
                <QuoteForm
                  requestId={r.id}
                  products={products.map((p) => ({ id: p.id, title: p.title }))}
                  defaults={{
                    startsAt: utcToZonedLocalInput(r.startsAt),
                    endsAt: utcToZonedLocalInput(r.endsAt),
                    productId: r.productId,
                    quantity: r.quantity,
                    amount: r.estimatedTotalCents !== null ? centsToDecimalString(r.estimatedTotalCents) : "",
                  }}
                />
              </CardBody>
            </Card>
          ) : null}
          {data.quotes.length ? (
            <section aria-labelledby="pq-h" className="grid gap-3">
              <h2 id="pq-h" className="text-lg font-bold">{t("quotes")}</h2>
              {data.quotes.map((q) => (
                <QuoteView
                  key={q.id}
                  quote={q}
                  actions={q.status === "sent" && ctx.can.respondToRequests ? <RecordAction action={withdrawQuoteAction} id={q.id} label={t("withdrawQuote")} confirm={t("withdrawConfirm")} /> : null}
                />
              ))}
            </section>
          ) : null}
        </div>
        <aside className="grid content-start gap-3">
          {data.reservation ? (
            <ButtonLink href={`/pro/reservations/${data.reservation.id}`} className="w-full">{t("viewReservation")}</ButtonLink>
          ) : null}
          {data.conversationId ? (
            <ButtonLink href={`/pro/messages/${data.conversationId}`} variant="secondary" className="w-full">
              <MessageSquare className="h-4 w-4" aria-hidden />
              {t("openConversation")}
            </ButtonLink>
          ) : null}
        </aside>
      </div>
    </>
  );
}

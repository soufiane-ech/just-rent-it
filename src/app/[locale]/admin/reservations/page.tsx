import { getTranslations, setRequestLocale } from "next-intl/server";
import { cancelReservationAdminAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, PageHeader } from "@/components/ui/card";
import { DateRange } from "@/components/ui/date-range";
import { TextAreaField } from "@/components/ui/fields";
import { Money } from "@/components/ui/money";
import { StatusBadge } from "@/components/ui/status-badge";
import { Link } from "@/i18n/navigation";
import { adminFindReservation } from "@/server/services/reservations";

export default async function AdminReservationsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const ref = (sp.ref ?? "").slice(0, 40);
  const [t, r] = await Promise.all([getTranslations("admin.reservations"), ref ? adminFindReservation(ref) : Promise.resolve(null)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <label htmlFor="ref" className="sr-only">{t("reference")}</label>
        <input id="ref" name="ref" defaultValue={ref} placeholder="B-XXXXXX" className="h-10 w-56 rounded-md border border-sand-400 px-3 text-sm" dir="ltr" />
        <button type="submit" className="h-10 rounded-md bg-ink-800 px-4 text-sm font-semibold text-white">{t("find")}</button>
      </form>
      {ref && !r ? <p className="text-sm text-text-muted">{t("notFound")}</p> : null}
      {r ? (
        <Card>
          <CardBody className="grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold" dir="ltr">{r.reference}</p>
                <p className="text-sm text-text-muted"><Link href={`/admin/businesses/${r.businessId}`} className="underline">{r.businessName}</Link> · {r.customerName ?? "—"}</p>
                <p className="text-sm">{r.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</p>
                <p className="text-sm"><DateRange start={r.startsAt} end={r.endsAt} />{r.totalCents !== null ? <> · <Money cents={r.totalCents} /></> : null}</p>
              </div>
              <StatusBadge kind="reservation" status={r.status} />
            </div>
            {r.status === "confirmed" || r.status === "in_progress" ? (
              <RefreshForm action={cancelReservationAdminAction} className="grid max-w-md gap-3" confirm={t("cancelConfirm")}>
                <input type="hidden" name="reservationId" value={r.id} />
                <TextAreaField label={t("reason")} name="reason" rows={2} required maxLength={500} />
                <div><SubmitButton variant="danger">{t("cancel")}</SubmitButton></div>
              </RefreshForm>
            ) : null}
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}

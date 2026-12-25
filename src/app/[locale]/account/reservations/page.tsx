import { CalendarDays } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { DateRange } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireViewer } from "@/server/auth/session";
import { listCustomerReservations } from "@/server/services/reservations";

export default async function CustomerReservationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("reservations"), listCustomerReservations(viewer)]);
  return (
    <>
      <PageHeader title={t("customerTitle")} description={t("customerSubtitle")} />
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/account/reservations/${r.id}`} className="block rounded-lg border border-sand-300 bg-white p-4 hover:border-ink-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</p>
                    <p className="text-sm text-text-muted">{r.businessName} · <span dir="ltr">{r.reference}</span></p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.status === "completed" && !r.reviewId ? <span className="rounded-full bg-clay-600 px-2 py-0.5 text-xs font-bold text-white">{t("toReview")}</span> : null}
                    <StatusBadge kind="reservation" status={r.status} />
                  </div>
                </div>
                <p className="mt-2 text-sm">
                  <DateRange start={r.startsAt} end={r.endsAt} />
                  {r.totalCents !== null ? <> · <Money cents={r.totalCents} className="font-semibold" /></> : null}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={CalendarDays} title={t("emptyCustomerTitle")} description={t("emptyCustomerBody")} action={<ButtonLink href="/search">{t("explore")}</ButtonLink>} />
      )}
    </>
  );
}

import { CalendarDays } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/card";
import { DateRange } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { requireBusinessPage } from "@/server/auth/session";
import { listBusinessReservations, type ReservationScope } from "@/server/services/reservations";

const SCOPES = ["upcoming", "ongoing", "past", "cancelled", "all"] as const;

export default async function ProReservationsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const sp = await searchParams;
  const scope = ((SCOPES as readonly string[]).includes(sp.scope ?? "") ? sp.scope : "upcoming") as ReservationScope;
  const [t, items] = await Promise.all([getTranslations("pro.reservations"), listBusinessReservations(ctx, scope)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1 overflow-x-auto">
        {SCOPES.map((s) => (
          <Link key={s} href={{ pathname: "/pro/reservations", query: { scope: s } }} aria-current={scope === s ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", scope === s ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {t(`scopes.${s}`)}
          </Link>
        ))}
      </nav>
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/pro/reservations/${r.id}`} className="block rounded-lg border border-sand-300 bg-white p-4 hover:border-ink-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</p>
                    <p className="text-sm text-text-muted">{r.customerName ?? t("deletedCustomer")} · <span dir="ltr">{r.reference}</span></p>
                  </div>
                  <StatusBadge kind="reservation" status={r.status} />
                </div>
                <p className="mt-2 text-sm"><DateRange start={r.startsAt} end={r.endsAt} />{r.totalCents !== null ? <> · <Money cents={r.totalCents} className="font-semibold" /></> : null}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={CalendarDays} title={t("emptyTitle")} description={t("emptyBody")} />
      )}
    </>
  );
}

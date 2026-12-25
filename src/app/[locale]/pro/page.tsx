import { CalendarClock, CalendarDays, Eye, Inbox, MessageCircle, Package, PackageX, Percent, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Stat } from "@/components/pro/stat";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateRange } from "@/components/ui/date-range";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { businessOverview } from "@/server/services/analytics";
import { listBusinessRequests } from "@/server/services/requests";
import { listBusinessReservations } from "@/server/services/reservations";

export default async function ProOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, o, requests, upcoming] = await Promise.all([
    getTranslations("pro.overview"),
    businessOverview(ctx.business.id),
    listBusinessRequests(ctx, "open"),
    listBusinessReservations(ctx, "upcoming"),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={ctx.can.manageDraftProducts ? <ButtonLink href="/pro/products/new"><Plus className="h-4 w-4" aria-hidden />{t("addProduct")}</ButtonLink> : null}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("pendingRequests")} value={o.pendingRequests} icon={Inbox} href="/pro/requests" />
        <Stat label={t("upcoming")} value={o.upcomingReservations} icon={CalendarDays} href="/pro/reservations" />
        <Stat label={t("active")} value={o.activeRentals} icon={CalendarClock} href="/pro/reservations?scope=ongoing" />
        <Stat label={t("activeProducts")} value={o.activeProducts} icon={Package} href="/pro/products" hint={t("drafts", { count: o.draftProducts })} />
        <Stat label={t("views30")} value={o.views30} icon={Eye} href="/pro/analytics" />
        <Stat label={t("contacts30")} value={o.contactClicks30} icon={MessageCircle} href="/pro/analytics" />
        <Stat label={t("responseRate")} value={o.responseRate === null ? "—" : `${o.responseRate} %`} icon={Percent} hint={t("responseRateHint")} />
        <Stat label={t("unavailableNow")} value={o.unavailableNow} icon={PackageX} href="/pro/calendar" />
      </div>
      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("openRequests")} actions={<Link href="/pro/requests" className="text-sm font-semibold text-ink-700 underline">{t("seeAll")}</Link>} />
          <CardBody>
            {requests.length ? (
              <ul className="divide-y divide-sand-200">
                {requests.slice(0, 5).map((r) => (
                  <li key={r.id} className="py-2.5">
                    <Link href={`/pro/requests/${r.id}`} className="flex items-start justify-between gap-3 hover:underline">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.productTitle}</span>
                        <span className="block text-xs text-text-muted">{r.customerName ?? "—"} · <DateRange start={r.startsAt} end={r.endsAt} /></span>
                      </span>
                      <StatusBadge kind="request" status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">{t("noOpenRequests")}</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("nextReservations")} actions={<Link href="/pro/reservations" className="text-sm font-semibold text-ink-700 underline">{t("seeAll")}</Link>} />
          <CardBody>
            {upcoming.length ? (
              <ul className="divide-y divide-sand-200">
                {upcoming.slice(0, 5).map((r) => (
                  <li key={r.id} className="py-2.5">
                    <Link href={`/pro/reservations/${r.id}`} className="block hover:underline">
                      <span className="block truncate font-medium">{r.items.map((i) => `${i.quantity} × ${i.title}`).join(", ")}</span>
                      <span className="block text-xs text-text-muted">{r.customerName ?? "—"} · <DateRange start={r.startsAt} end={r.endsAt} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">{t("noUpcoming")}</p>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}

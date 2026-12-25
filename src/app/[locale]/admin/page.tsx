import { CalendarCheck, Flag, Inbox, Package, PackageSearch, Store, UserCheck, Users } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Stat } from "@/components/pro/stat";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { platformMetrics } from "@/server/services/analytics";

export default async function AdminDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, format, m] = await Promise.all([getTranslations("admin.dashboard"), getFormatter(), platformMetrics()]);
  const c = m.counts as Record<string, number | null>;
  const n = (k: string) => Number(c[k] ?? 0);
  const conv = c.request_to_reservation;
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("pendingBusinesses")} value={n("pending_businesses")} icon={Store} href="/admin/businesses?status=submitted" />
        <Stat label={t("pendingProducts")} value={n("pending_products")} icon={PackageSearch} href="/admin/products?status=pending_review" />
        <Stat label={t("openReports")} value={n("open_reports")} icon={Flag} href="/admin/reports" />
        <Stat label={t("approvedBusinesses")} value={`${n("approved_businesses")} / ${n("businesses")}`} icon={Store} href="/admin/businesses" />
        <Stat label={t("publishedProducts")} value={n("published_products")} icon={Package} />
        <Stat label={t("customers")} value={n("customers")} icon={Users} hint={t("professionals", { count: n("professionals") })} />
        <Stat label={t("activeUsers30")} value={n("active_users30")} icon={UserCheck} />
        <Stat label={t("requests30")} value={n("requests30")} icon={Inbox} hint={t("total", { count: n("requests") })} />
        <Stat label={t("reservations30")} value={n("reservations30")} icon={CalendarCheck} hint={t("total", { count: n("reservations") })} />
        <Stat label={t("conversion")} value={conv === null || conv === undefined ? "—" : format.number(Number(conv), { style: "percent", maximumFractionDigits: 0 })} icon={CalendarCheck} hint={t("conversionHint")} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {[
          { title: t("byCity"), rows: m.byCity },
          { title: t("byCategory"), rows: m.byCategory },
        ].map((block) => (
          <Card key={block.title}>
            <CardHeader title={block.title} />
            <CardBody>
              {block.rows.length ? (
                <table className="w-full text-sm">
                  <tbody>
                    {block.rows.map((r) => (
                      <tr key={r.name} className="border-t border-sand-200 first:border-0">
                        <td className="py-1.5">{r.name}</td>
                        <td className="py-1.5 text-end tabular-nums">{r.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-text-muted">{t("noData")}</p>
              )}
            </CardBody>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-xs text-text-muted">{t("definitions")}</p>
    </>
  );
}

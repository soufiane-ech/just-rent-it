import { CalendarCheck, Eye, Inbox, MessageCircle, Percent } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Stat } from "@/components/pro/stat";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { utcToZonedLocalInput } from "@/domain/time";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireBusinessPage } from "@/server/auth/session";
import { businessDailyViews, businessOverview, topProducts } from "@/server/services/analytics";

const DAYS = 30;

export default async function ProAnalyticsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, format, o, daily, top] = await Promise.all([
    getTranslations("pro.analytics"),
    getFormatter(),
    businessOverview(ctx.business.id),
    businessDailyViews(ctx.business.id, DAYS),
    topProducts(ctx.business.id, 10),
  ]);
  const today = utcToZonedLocalInput(new Date()).slice(0, 10);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (DAYS - 1 - i));
    return d.toISOString().slice(0, 10);
  });
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series = days.map((d) => ({ day: d, views: Number(byDay.get(d)?.views ?? 0), inquiries: Number(byDay.get(d)?.inquiries ?? 0) }));
  const max = Math.max(1, ...series.map((s) => s.views));
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={t("views")} value={o.views30} icon={Eye} />
        <Stat label={t("inquiries")} value={o.inquiries30} icon={Inbox} />
        <Stat label={t("contacts")} value={o.contactClicks30} icon={MessageCircle} />
        <Stat label={t("reservations")} value={o.confirmedLast30} icon={CalendarCheck} />
        <Stat label={t("responseRate")} value={o.responseRate === null ? "—" : `${o.responseRate} %`} icon={Percent} hint={t("responseRateHint")} />
      </div>
      <Card className="mt-6">
        <CardHeader title={t("dailyTitle")} description={t("dailyHint")} />
        <CardBody>
          <div className="flex h-40 items-end gap-1" role="img" aria-label={t("chartLabel", { total: o.views30 })}>
            {series.map((s) => (
              <div key={s.day} className="flex h-full flex-1 flex-col justify-end" title={`${format.dateTime(new Date(`${s.day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })}: ${s.views}`}>
                <div className="rounded-t bg-ink-700" style={{ height: `${(s.views / max) * 100}%`, minHeight: s.views ? 2 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-text-subtle">
            <span>{format.dateTime(new Date(`${days[0]}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })}</span>
            <span>{format.dateTime(new Date(`${today}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" })}</span>
          </div>
          <table className="sr-only">
            <caption>{t("dailyTitle")}</caption>
            <thead><tr><th scope="col">{t("day")}</th><th scope="col">{t("views")}</th><th scope="col">{t("inquiries")}</th></tr></thead>
            <tbody>{series.map((s) => <tr key={s.day}><td>{s.day}</td><td>{s.views}</td><td>{s.inquiries}</td></tr>)}</tbody>
          </table>
        </CardBody>
      </Card>
      <Card className="mt-6">
        <CardHeader title={t("topTitle")} description={t("topHint")} />
        <CardBody>
          {top.length ? (
            <table className="w-full text-sm">
              <thead className="text-xs text-text-muted">
                <tr><th scope="col" className="py-1 text-start font-medium">{t("product")}</th><th scope="col" className="py-1 text-end font-medium">{t("views")}</th><th scope="col" className="py-1 text-end font-medium">{t("inquiries")}</th></tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.id} className="border-t border-sand-200">
                    <td className="py-2"><Link href={`/pro/products/${p.id}`} className="hover:underline">{p.title}</Link></td>
                    <td className="py-2 text-end tabular-nums">{p.views}</td>
                    <td className="py-2 text-end tabular-nums">{p.requests}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-text-muted">{t("noData")}</p>
          )}
          <p className="mt-4 text-xs text-text-muted">{t("methodology")}</p>
        </CardBody>
      </Card>
    </>
  );
}

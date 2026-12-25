import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { StatusBadge } from "@/components/ui/status-badge";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { adminListReports } from "@/server/services/reports";

const STATUSES = ["active", "open", "in_review", "resolved", "dismissed"] as const;

export default async function AdminReportsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "active";
  const page = pageOf(sp.page);
  const [t, data] = await Promise.all([
    getTranslations("admin.reports"),
    adminListReports({ status: status === "active" ? undefined : (status as "open" | "in_review" | "resolved" | "dismissed"), page }),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1 overflow-x-auto">
        {STATUSES.map((s) => (
          <Link key={s} href={{ pathname: "/admin/reports", query: { status: s } }} aria-current={status === s ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", status === s ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {t(`filters.${s}`)}
          </Link>
        ))}
      </nav>
      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-300 bg-white">
        {data.rows.map(({ report: r, reporterName }) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <Link href={`/admin/reports/${r.id}`} className="font-semibold hover:underline">{t(`targets.${r.targetType}`)} · {t(`reasons.${r.reason}`)}</Link>
              <p className="text-xs text-text-muted">{reporterName ?? "—"} · <DateTime value={r.createdAt} /></p>
            </div>
            <StatusBadge kind="report" status={r.status} />
          </li>
        ))}
        {!data.rows.length ? <li className="px-4 py-6 text-center text-sm text-text-muted">{t("empty")}</li> : null}
      </ul>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/reports" query={{ status }} />
    </>
  );
}

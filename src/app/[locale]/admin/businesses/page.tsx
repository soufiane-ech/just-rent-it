import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { StatusBadge } from "@/components/ui/status-badge";
import type { BusinessStatus } from "@/domain/state-machines";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { adminListBusinesses } from "@/server/services/businesses";

const STATUSES = ["all", "submitted", "under_review", "approved", "rejected", "suspended", "draft"] as const;

export default async function AdminBusinessesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "all";
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").slice(0, 100);
  const [t, ts, data] = await Promise.all([
    getTranslations("admin.businesses"),
    getTranslations("status.business"),
    adminListBusinesses({ status: status === "all" ? undefined : (status as BusinessStatus), q: q || undefined, page }),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form method="get" className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="status" value={status} />
        <label htmlFor="bq" className="sr-only">{t("search")}</label>
        <input id="bq" name="q" defaultValue={q} placeholder={t("search")} className="h-10 w-64 rounded-md border border-sand-400 px-3 text-sm" />
        <button type="submit" className="h-10 rounded-md bg-ink-800 px-4 text-sm font-semibold text-white">{t("searchButton")}</button>
      </form>
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1 overflow-x-auto">
        {STATUSES.map((s) => (
          <Link key={s} href={{ pathname: "/admin/businesses", query: { status: s, ...(q ? { q } : {}) } }} aria-current={status === s ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", status === s ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {s === "all" ? t("all") : ts(s)}
          </Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-lg border border-sand-300 bg-white">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-sand-100 text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-4 py-2 text-start font-medium">{t("name")}</th>
              <th scope="col" className="px-4 py-2 text-start font-medium">{t("city")}</th>
              <th scope="col" className="px-4 py-2 text-start font-medium">{t("status")}</th>
              <th scope="col" className="px-4 py-2 text-end font-medium">{t("listings")}</th>
              <th scope="col" className="px-4 py-2 text-start font-medium">{t("submitted")}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((b) => (
              <tr key={b.id} className="border-t border-sand-200">
                <td className="px-4 py-2.5"><Link href={`/admin/businesses/${b.id}`} className="font-semibold hover:underline">{b.name}</Link>{b.verifiedAt ? <span className="ms-2 text-xs text-leaf-700">✓ {t("verified")}</span> : null}</td>
                <td className="px-4 py-2.5">{b.cityName ?? "—"}</td>
                <td className="px-4 py-2.5"><StatusBadge kind="business" status={b.status} /></td>
                <td className="px-4 py-2.5 text-end tabular-nums">{b.productCount}</td>
                <td className="px-4 py-2.5 text-text-muted">{b.submittedAt ? <DateTime value={b.submittedAt} dateOnly /> : "—"}</td>
              </tr>
            ))}
            {!data.rows.length ? <tr><td colSpan={5} className="px-4 py-6 text-center text-text-muted">{t("empty")}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/businesses" query={{ status, ...(q ? { q } : {}) }} />
    </>
  );
}

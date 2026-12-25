import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { StatusBadge } from "@/components/ui/status-badge";
import type { ProductStatus } from "@/domain/state-machines";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { adminListProducts } from "@/server/services/products";

const STATUSES = ["all", "pending_review", "published", "unpublished", "rejected", "draft"] as const;

export default async function AdminProductsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "pending_review";
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").slice(0, 100);
  const [t, ts, data] = await Promise.all([
    getTranslations("admin.products"),
    getTranslations("status.product"),
    adminListProducts({ status: status === "all" ? undefined : (status as ProductStatus), q: q || undefined, page }),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form method="get" className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="status" value={status} />
        <label htmlFor="pq" className="sr-only">{t("search")}</label>
        <input id="pq" name="q" defaultValue={q} placeholder={t("search")} className="h-10 w-64 rounded-md border border-sand-400 px-3 text-sm" />
        <button type="submit" className="h-10 rounded-md bg-ink-800 px-4 text-sm font-semibold text-white">{t("searchButton")}</button>
      </form>
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1 overflow-x-auto">
        {STATUSES.map((s) => (
          <Link key={s} href={{ pathname: "/admin/products", query: { status: s } }} aria-current={status === s ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", status === s ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {s === "all" ? t("all") : ts(s)}
          </Link>
        ))}
      </nav>
      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-300 bg-white">
        {data.rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <Link href={`/admin/products/${p.id}`} className="font-semibold hover:underline">{p.title}</Link>
              <p className="text-xs text-text-muted">{p.businessName} · <DateTime value={p.updatedAt} /></p>
            </div>
            <StatusBadge kind="product" status={p.status} />
          </li>
        ))}
        {!data.rows.length ? <li className="px-4 py-6 text-center text-sm text-text-muted">{t("empty")}</li> : null}
      </ul>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/products" query={{ status, ...(q ? { q } : {}) }} />
    </>
  );
}

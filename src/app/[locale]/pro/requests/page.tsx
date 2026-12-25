import { Inbox } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/ui/card";
import { DateRange, RelativeTime } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { requireBusinessPage } from "@/server/auth/session";
import { listBusinessRequests } from "@/server/services/requests";

const FILTERS = ["open", "closed", "all"] as const;

export default async function ProRequestsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const sp = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(sp.filter ?? "") ? (sp.filter as (typeof FILTERS)[number]) : "open";
  const [t, items] = await Promise.all([getTranslations("pro.requests"), listBusinessRequests(ctx, filter)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1">
        {FILTERS.map((f) => (
          <Link key={f} href={{ pathname: "/pro/requests", query: { filter: f } }} aria-current={filter === f ? "page" : undefined} className={cn("rounded-full px-3 py-1.5 text-sm font-medium", filter === f ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {t(`filters.${f}`)}
          </Link>
        ))}
      </nav>
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/pro/requests/${r.id}`} className="block rounded-lg border border-sand-300 bg-white p-4 hover:border-ink-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.productTitle}</p>
                    <p className="text-sm text-text-muted">{r.customerName ?? t("deletedCustomer")} · {t(`type.${r.type}`)} · <span dir="ltr">{r.reference}</span></p>
                  </div>
                  <StatusBadge kind="request" status={r.status} />
                </div>
                <p className="mt-2 text-sm"><DateRange start={r.startsAt} end={r.endsAt} /> · {t("quantityN", { count: r.quantity })}</p>
                <p className="mt-1 text-xs text-text-subtle"><RelativeTime value={r.createdAt} /></p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Inbox} title={t("emptyTitle")} description={t("emptyBody")} />
      )}
    </>
  );
}

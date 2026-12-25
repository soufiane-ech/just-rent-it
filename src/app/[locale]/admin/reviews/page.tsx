import { getTranslations, setRequestLocale } from "next-intl/server";
import { reviewStatusAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { SubmitButton } from "@/components/ui/action-form";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { Stars } from "@/components/ui/rating";
import { StatusBadge } from "@/components/ui/status-badge";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { adminListReviews } from "@/server/services/reviews";

const STATUSES = ["all", "published", "hidden"] as const;

export default async function AdminReviewsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "all";
  const page = pageOf(sp.page);
  const [t, data] = await Promise.all([getTranslations("admin.reviews"), adminListReviews(status === "all" ? undefined : (status as "published" | "hidden"), page)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1">
        {STATUSES.map((s) => (
          <Link key={s} href={{ pathname: "/admin/reviews", query: { status: s } }} aria-current={status === s ? "page" : undefined} className={cn("rounded-full px-3 py-1.5 text-sm font-medium", status === s ? "bg-ink-800 text-white" : "bg-white hover:bg-sand-200")}>
            {t(`filters.${s}`)}
          </Link>
        ))}
      </nav>
      <ul className="grid gap-3">
        {data.rows.map(({ review: r, businessName, customerName }) => (
          <li key={r.id} id={r.id} className={cn("rounded-lg border bg-white p-4", sp.focus === r.id ? "border-clay-600" : "border-sand-300")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Stars value={r.rating} />
                <span className="font-semibold">{businessName}</span>
                <span className="text-text-muted">{customerName ?? "—"} · <DateTime value={r.createdAt} dateOnly /></span>
              </div>
              <StatusBadge kind="review" status={r.status} />
            </div>
            {r.body ? <p className="mt-2 whitespace-pre-line text-sm">{r.body}</p> : null}
            {r.businessResponse ? <p className="mt-2 rounded-md bg-sand-100 p-2 text-sm">{r.businessResponse}</p> : null}
            <RefreshForm action={reviewStatusAction} className="mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="reviewId" value={r.id} />
              <input type="hidden" name="status" value={r.status === "published" ? "hidden" : "published"} />
              <label className="sr-only" htmlFor={`note-${r.id}`}>{t("note")}</label>
              <input id={`note-${r.id}`} name="note" maxLength={1500} placeholder={t("note")} className="h-9 w-64 rounded-md border border-sand-400 px-3 text-sm" />
              <SubmitButton size="sm" variant={r.status === "published" ? "danger" : "secondary"}>{r.status === "published" ? t("hide") : t("restore")}</SubmitButton>
            </RefreshForm>
          </li>
        ))}
        {!data.rows.length ? <li className="rounded-lg border border-sand-300 bg-white px-4 py-6 text-center text-sm text-text-muted">{t("empty")}</li> : null}
      </ul>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/reviews" query={{ status }} />
    </>
  );
}

import { getTranslations, setRequestLocale } from "next-intl/server";
import { suspendUserAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { SubmitButton } from "@/components/ui/action-form";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { adminSearchUsers } from "@/server/services/admin";

export default async function AdminUsersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const page = pageOf(sp.page);
  const [t, data] = await Promise.all([getTranslations("admin.users"), adminSearchUsers(q, page)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form method="get" className="mb-4 flex flex-wrap gap-2" role="search">
        <label htmlFor="uq" className="sr-only">{t("search")}</label>
        <input id="uq" name="q" defaultValue={q} placeholder={t("search")} className="h-10 w-72 rounded-md border border-sand-400 px-3 text-sm" />
        <button type="submit" className="h-10 rounded-md bg-ink-800 px-4 text-sm font-semibold text-white">{t("searchButton")}</button>
      </form>
      <ul className="divide-y divide-sand-200 rounded-lg border border-sand-300 bg-white">
        {data.rows.map((u) => (
          <li key={u.id} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{u.deletedAt ? t("deleted") : u.name} {u.role === "admin" ? <span className="ms-1 rounded bg-ink-800 px-1.5 py-0.5 text-xs text-white">admin</span> : null}</p>
              <p className="truncate text-text-muted">{u.deletedAt ? "—" : u.email} · {t(`types.${u.accountType}`)} · <DateTime value={u.createdAt} dateOnly /></p>
              <p className="text-xs text-text-muted">
                {u.emailVerified ? t("emailVerified") : t("emailNotVerified")} · {u.twoFactorEnabled ? t("twoFactorOn") : t("twoFactorOff")}
                {u.banned ? <span className="ms-2 font-semibold text-danger-700">{t("suspended")}{u.banReason ? ` — ${u.banReason}` : ""}</span> : null}
              </p>
            </div>
            {u.role !== "admin" && !u.deletedAt ? (
              <RefreshForm action={suspendUserAction} className="flex flex-wrap items-end gap-2" confirm={u.banned ? undefined : t("suspendConfirm")}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="suspend" value={u.banned ? "0" : "1"} />
                {!u.banned ? (
                  <>
                    <label className="sr-only" htmlFor={`r-${u.id}`}>{t("reason")}</label>
                    <input id={`r-${u.id}`} name="reason" maxLength={500} placeholder={t("reason")} className="h-9 w-48 rounded-md border border-sand-400 px-3 text-sm" />
                  </>
                ) : null}
                <SubmitButton size="sm" variant={u.banned ? "secondary" : "danger"}>{u.banned ? t("reactivate") : t("suspend")}</SubmitButton>
              </RefreshForm>
            ) : null}
          </li>
        ))}
        {!data.rows.length ? <li className="px-4 py-6 text-center text-sm text-text-muted">{t("empty")}</li> : null}
      </ul>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/users" query={q ? { q } : {}} />
    </>
  );
}

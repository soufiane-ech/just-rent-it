import { getTranslations, setRequestLocale } from "next-intl/server";
import { pageOf, SimplePager } from "@/components/admin/simple-pager";
import { PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { adminAuditTargetTypes, adminListAuditLogs } from "@/server/services/admin";

export default async function AdminAuditPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const targetType = (sp.type ?? "").slice(0, 40) || undefined;
  const action = (sp.action ?? "").slice(0, 60) || undefined;
  const [t, types, data] = await Promise.all([getTranslations("admin.audit"), adminAuditTargetTypes(), adminListAuditLogs({ targetType, action, page })]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <label htmlFor="at" className="sr-only">{t("targetType")}</label>
        <select id="at" name="type" defaultValue={targetType ?? ""} className="h-10 rounded-md border border-sand-400 px-3 text-sm">
          <option value="">{t("allTypes")}</option>
          {types.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <label htmlFor="aa" className="sr-only">{t("action")}</label>
        <input id="aa" name="action" defaultValue={action ?? ""} placeholder={t("action")} className="h-10 w-48 rounded-md border border-sand-400 px-3 text-sm" dir="ltr" />
        <button type="submit" className="h-10 rounded-md bg-ink-800 px-4 text-sm font-semibold text-white">{t("filter")}</button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-sand-300 bg-white">
        <table className="w-full min-w-[48rem] text-sm">
          <thead className="bg-sand-100 text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t("when")}</th>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t("actor")}</th>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t("action")}</th>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t("target")}</th>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t("details")}</th>
            </tr>
          </thead>
          <tbody dir="ltr">
            {data.rows.map(({ log, actorName, actorEmail }) => (
              <tr key={log.id} className="border-t border-sand-200 align-top">
                <td className="whitespace-nowrap px-3 py-2"><DateTime value={log.createdAt} /></td>
                <td className="px-3 py-2">{actorName ?? log.actorRole}<span className="block text-xs text-text-muted">{actorEmail ?? ""} · {log.actorRole}</span></td>
                <td className="px-3 py-2 font-mono text-xs">{log.action}</td>
                <td className="px-3 py-2 font-mono text-xs">{log.targetType}<span className="block text-text-muted">{log.targetId}</span></td>
                <td className="max-w-xs px-3 py-2 text-xs text-text-muted">{log.reason ? <span className="block">“{log.reason}”</span> : null}{log.changes ? <code className="break-all">{JSON.stringify(log.changes)}</code> : null}</td>
              </tr>
            ))}
            {!data.rows.length ? <tr><td colSpan={5} className="px-3 py-6 text-center text-text-muted">{t("empty")}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <SimplePager page={page} hasMore={data.hasMore} pathname="/admin/audit" query={{ ...(targetType ? { type: targetType } : {}), ...(action ? { action } : {}) }} />
    </>
  );
}

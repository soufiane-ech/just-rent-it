import { ArrowLeft, EyeOff } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { hideMessageAction, updateReportAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { SelectField, TextAreaField } from "@/components/ui/fields";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireAdminPage } from "@/server/auth/session";
import { moderationGetConversation } from "@/server/services/messaging";
import { adminGetReport } from "@/server/services/reports";
import { uuidSchema } from "@/server/validation";

export default async function AdminReportPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const admin = await requireAdminPage(locale as Locale);
  const [t, data, sp] = await Promise.all([getTranslations("admin.reports"), adminGetReport(id), searchParams]);
  if (!data) notFound();
  const r = data.report;
  const active = r.status === "open" || r.status === "in_review";
  // Private messages are only shown on explicit request, for an ACTIVE report, and the access is audited.
  const showConversation = r.targetType === "conversation" && active && sp.view === "1";
  const messages = showConversation ? await moderationGetConversation(admin, r.targetId, r.id) : null;
  return (
    <>
      <PageHeader
        back={<Link href="/admin/reports" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={`${t(`targets.${r.targetType}`)} · ${t(`reasons.${r.reason}`)}`}
        description={<>{data.reporterName ?? "—"} · <DateTime value={r.createdAt} /></>}
        actions={<StatusBadge kind="report" status={r.status} />}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardBody className="grid gap-3 text-sm">
              <p><strong>{t("target")}:</strong> {data.target?.href ? <Link href={data.target.href as never} className="underline">{data.target.label}</Link> : (data.target?.label ?? t("targetGone"))}</p>
              {r.details ? <p className="whitespace-pre-line rounded-md bg-sand-100 p-3">{r.details}</p> : <p className="text-text-muted">{t("noDetails")}</p>}
              {r.moderatorNote ? <p><strong>{t("moderatorNote")}:</strong> {r.moderatorNote}</p> : null}
            </CardBody>
          </Card>
          {r.targetType === "conversation" && active ? (
            <Card>
              <CardHeader title={t("conversation")} description={t("conversationHint")} />
              <CardBody>
                {!messages ? (
                  <Link href={{ pathname: `/admin/reports/${r.id}`, query: { view: "1" } }} className="font-semibold text-ink-700 underline">{t("openConversation")}</Link>
                ) : (
                  <>
                    <Notice tone="warning" className="mb-4">{t("auditedNotice")}</Notice>
                    <ol className="grid gap-2 text-sm">
                      {messages.map((m) => (
                        <li key={m.id} className="rounded-md border border-sand-200 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                            <span>{m.kind === "system" ? t("system") : (m.senderName ?? "—")} · <DateTime value={m.createdAt} /></span>
                            {m.kind === "user" ? (
                              <RefreshForm action={hideMessageAction} showSuccess={false}>
                                <input type="hidden" name="conversationId" value={r.targetId} />
                                <input type="hidden" name="messageId" value={m.id} />
                                <input type="hidden" name="hidden" value={m.hidden ? "0" : "1"} />
                                <SubmitButton variant="link" size="sm">{m.hidden ? t("unhide") : t("hide")}</SubmitButton>
                              </RefreshForm>
                            ) : null}
                          </div>
                          <p className={m.hidden ? "mt-1 whitespace-pre-line text-text-subtle line-through" : "mt-1 whitespace-pre-line"}>
                            {m.hidden ? <EyeOff className="me-1 inline h-3.5 w-3.5" aria-hidden /> : null}
                            {m.body}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </CardBody>
            </Card>
          ) : null}
        </div>
        <aside>
          {active ? (
            <Card>
              <CardHeader title={t("decision")} />
              <CardBody>
                <RefreshForm action={updateReportAction} className="grid gap-3">
                  <input type="hidden" name="reportId" value={r.id} />
                  <SelectField label={t("newStatus")} name="status" defaultValue={r.status === "open" ? "in_review" : "resolved"}>
                    {r.status === "open" ? <option value="in_review">{t("filters.in_review")}</option> : null}
                    <option value="resolved">{t("filters.resolved")}</option>
                    <option value="dismissed">{t("filters.dismissed")}</option>
                  </SelectField>
                  <TextAreaField label={t("note")} name="note" rows={3} maxLength={1500} />
                  <div><SubmitButton>{t("apply")}</SubmitButton></div>
                </RefreshForm>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </>
  );
}

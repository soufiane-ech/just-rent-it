import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { decideBusinessAction, setSubscriptionAction, setVerifiedAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateTime } from "@/components/ui/date-range";
import { SelectField, TextAreaField } from "@/components/ui/fields";
import { StatusBadge } from "@/components/ui/status-badge";
import { businessMachine, type BusinessStatus } from "@/domain/state-machines";
import { Link } from "@/i18n/navigation";
import { requireAdminPage } from "@/server/auth/session";
import { adminGetBusiness, adminListDocuments } from "@/server/services/businesses";
import { getBusinessSubscription, listPlans, monetizationEnabled } from "@/server/services/subscriptions";
import { signedDocumentUrl } from "@/server/signed-url";
import { uuidSchema } from "@/server/validation";
import type { Locale } from "@/i18n/config";

export default async function AdminBusinessPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const admin = await requireAdminPage(locale as Locale);
  const [t, ts, data] = await Promise.all([getTranslations("admin.businesses"), getTranslations("status.business"), adminGetBusiness(id)]);
  if (!data) notFound();
  const [docs, sub, plans] = await Promise.all([adminListDocuments(admin.id, id), getBusinessSubscription(id), listPlans()]);
  const b = data.business;
  const targets = businessMachine.targets(b.status as BusinessStatus, "admin");
  const field = (label: string, value: React.ReactNode) => (
    <div><dt className="text-text-muted">{label}</dt><dd className="font-medium break-words">{value || "—"}</dd></div>
  );
  return (
    <>
      <PageHeader
        back={<Link href="/admin/businesses" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={b.name}
        description={data.city?.nameFr ?? undefined}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge kind="business" status={b.status} />
            {b.status === "approved" ? <ButtonLink href={`/businesses/${b.slug}`} variant="secondary" size="sm" target="_blank"><ExternalLink className="h-4 w-4" aria-hidden />{t("viewPublic")}</ButtonLink> : null}
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title={t("publicInfo")} />
            <CardBody>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {field(t("description"), b.description)}
                {field(t("address"), b.address)}
                {field(t("serviceArea"), b.serviceArea)}
                {field(t("publicPhone"), b.publicPhone)}
                {field(t("whatsapp"), b.whatsappPhone)}
                {field(t("publicEmail"), b.publicEmail)}
                {field(t("website"), b.website)}
                {field(t("categories"), data.categories.map((c) => c.nameFr).join(", "))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("privateInfo")} description={t("privateHint")} />
            <CardBody>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {field(t("contactPerson"), b.contactPersonName)}
                {field(t("professionalEmail"), b.professionalEmail)}
                {field(t("professionalPhone"), b.professionalPhone)}
                {field(t("registration"), b.registrationNumber)}
                {field(t("members"), data.members.map((m) => `${m.name} <${m.email}> (${m.role})`).join(", "))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("documents")} description={t("documentsHint")} />
            <CardBody>
              {docs.length ? (
                <ul className="divide-y divide-sand-200 text-sm">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 truncate">{d.fileName} <span className="text-xs text-text-muted">({Math.round(d.sizeBytes / 1024)} KB)</span></span>
                      <a href={signedDocumentUrl(d.id, admin.id)} className="inline-flex shrink-0 items-center gap-1 font-semibold text-ink-700 underline" rel="noopener">
                        <Download className="h-4 w-4" aria-hidden />{t("download")}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text-muted">{t("noDocuments")}</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("history")} />
            <CardBody>
              <ol className="grid gap-2 text-sm">
                {data.history.map(({ event: e, actorName }) => (
                  <li key={e.id} className="flex flex-wrap gap-x-2">
                    <DateTime value={e.createdAt} className="text-text-muted" />
                    <span>{e.fromStatus ? `${ts(e.fromStatus as never)} → ` : ""}{ts(e.toStatus as never)}</span>
                    <span className="text-text-muted">· {actorName ?? "—"}</span>
                    {e.note ? <span className="w-full text-text-muted">“{e.note}”</span> : null}
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
        <aside className="grid content-start gap-4">
          {targets.length ? (
            <Card>
              <CardHeader title={t("decision")} />
              <CardBody>
                <RefreshForm action={decideBusinessAction} className="grid gap-3">
                  <input type="hidden" name="businessId" value={b.id} />
                  <SelectField label={t("newStatus")} name="to" defaultValue={targets[0]}>
                    {targets.map((s) => <option key={s} value={s}>{ts(s)}</option>)}
                  </SelectField>
                  <TextAreaField label={t("note")} name="note" rows={3} maxLength={1000} hint={t("noteHint")} />
                  <div><SubmitButton>{t("apply")}</SubmitButton></div>
                </RefreshForm>
              </CardBody>
            </Card>
          ) : null}
          {b.status === "approved" ? (
            <Card>
              <CardHeader title={t("verification")} description={t("verificationHint")} />
              <CardBody>
                <RefreshForm action={setVerifiedAction}>
                  <input type="hidden" name="businessId" value={b.id} />
                  <input type="hidden" name="verified" value={b.verifiedAt ? "0" : "1"} />
                  <SubmitButton variant={b.verifiedAt ? "secondary" : "primary"}>{b.verifiedAt ? t("unverify") : t("verify")}</SubmitButton>
                </RefreshForm>
              </CardBody>
            </Card>
          ) : null}
          <Card>
            <CardHeader title={t("subscription")} description={monetizationEnabled() ? undefined : t("monetizationOff")} />
            <CardBody>
              <RefreshForm action={setSubscriptionAction} className="grid gap-3">
                <input type="hidden" name="businessId" value={b.id} />
                <SelectField label={t("plan")} name="planId" defaultValue={sub?.plan.id ?? plans[0]?.id}>
                  {plans.map((p) => <option key={p.id} value={p.id}>{p.nameFr}</option>)}
                </SelectField>
                <SelectField label={t("subStatus")} name="status" defaultValue={sub?.subscription.status ?? "complimentary"}>
                  {(["complimentary", "trialing", "active", "past_due", "cancelled", "expired"] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                </SelectField>
                <div><SubmitButton variant="secondary" size="sm">{t("save")}</SubmitButton></div>
              </RefreshForm>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

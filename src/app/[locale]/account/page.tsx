import { CalendarDays, Inbox, Store } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PreferencesForm, ProfileForm } from "@/components/account/profile-forms";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { loadBusinessForUser, requireViewer } from "@/server/auth/session";
import { getPreferences } from "@/server/services/notifications";
import { listReviewEligibility } from "@/server/services/reviews";

export default async function AccountPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, prefs, membership, toReview, sp] = await Promise.all([
    getTranslations("account"),
    getPreferences(viewer.id),
    loadBusinessForUser(viewer.id),
    listReviewEligibility(viewer),
    searchParams,
  ]);
  return (
    <>
      <PageHeader title={t("overview.title", { name: viewer.name.split(" ")[0] ?? viewer.name })} description={t("overview.subtitle")} />
      {sp.welcome ? <Notice tone="success" className="mb-6">{t("overview.welcome")}</Notice> : null}
      {viewer.accountType === "professional" && !membership ? (
        <Notice tone="info" title={t("overview.proPendingTitle")} className="mb-6">
          <p>{t("overview.proPendingBody")}</p>
          <ButtonLink href="/pro/onboarding" size="sm" className="mt-3">{t("overview.proPendingCta")}</ButtonLink>
        </Notice>
      ) : null}
      {toReview.length ? (
        <Notice tone="info" title={t("overview.reviewTitle")} className="mb-6">
          <ul className="mt-1 space-y-1">
            {toReview.slice(0, 3).map((r) => (
              <li key={r.reservationId}>
                <Link href={`/account/reservations/${r.reservationId}`} className="font-semibold">{r.businessName} · {r.reference}</Link>
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Link href="/account/requests" className="flex items-center gap-3 rounded-lg border border-sand-300 bg-white p-4 font-semibold hover:border-ink-700"><Inbox className="h-5 w-5 text-clay-600" aria-hidden />{t("nav.requests")}</Link>
        <Link href="/account/reservations" className="flex items-center gap-3 rounded-lg border border-sand-300 bg-white p-4 font-semibold hover:border-ink-700"><CalendarDays className="h-5 w-5 text-clay-600" aria-hidden />{t("nav.reservations")}</Link>
        {membership ? (
          <Link href="/pro" className="flex items-center gap-3 rounded-lg border border-sand-300 bg-white p-4 font-semibold hover:border-ink-700"><Store className="h-5 w-5 text-clay-600" aria-hidden />{t("overview.proDashboard")}</Link>
        ) : null}
      </div>
      <div className="grid gap-6">
        <Card>
          <CardHeader title={t("profile.title")} description={t("profile.subtitle")} />
          <CardBody>
            <ProfileForm name={viewer.name} phone={viewer.phone} locale={viewer.locale} email={viewer.email} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("preferences.title")} description={t("preferences.subtitle")} />
          <CardBody>
            <PreferencesForm prefs={prefs} />
          </CardBody>
        </Card>
        <p className="text-sm text-text-muted">
          <Link href="/account/delete" className="font-semibold text-danger-700 underline underline-offset-4">{t("overview.deleteLink")}</Link>
        </p>
      </div>
    </>
  );
}

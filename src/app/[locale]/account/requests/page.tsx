import { Inbox } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { DateRange, DateTime } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { requireViewer } from "@/server/auth/session";
import { listCustomerRequests } from "@/server/services/requests";

export default async function CustomerRequestsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("requests"), listCustomerRequests(viewer)]);
  return (
    <>
      <PageHeader title={t("customerTitle")} description={t("customerSubtitle")} />
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/account/requests/${r.id}`} className="block rounded-lg border border-sand-300 bg-white p-4 hover:border-ink-700">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.productTitle}</p>
                    <p className="text-sm text-text-muted">{r.businessName} · {t(`type.${r.type}`)} · <span dir="ltr">{r.reference}</span></p>
                  </div>
                  <StatusBadge kind="request" status={r.status} />
                </div>
                <p className="mt-2 text-sm"><DateRange start={r.startsAt} end={r.endsAt} /> · {t("quantityN", { count: r.quantity })}</p>
                <p className="mt-1 text-xs text-text-subtle">{t("sentOn")} <DateTime value={r.createdAt} /></p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Inbox} title={t("emptyCustomerTitle")} description={t("emptyCustomerBody")} action={<ButtonLink href="/search">{t("explore")}</ButtonLink>} />
      )}
    </>
  );
}

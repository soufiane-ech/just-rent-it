import { Bell } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { markAllNotificationsReadAction } from "@/app/[locale]/account/actions";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/date-range";
import { EmptyState } from "@/components/ui/empty-state";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { loose } from "@/lib/i18n-loose";
import { cn } from "@/lib/cn";
import { requireViewer } from "@/server/auth/session";
import { NOTIFICATION_PARAM_DEFAULTS } from "@/lib/notification-params";
import { listNotifications } from "@/server/services/notifications";

export default async function NotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("notifications"), listNotifications(viewer.id, 100)]);
  const tl = loose(t);
  const unread = items.some((n) => !n.readAt);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          unread ? (
            <form action={markAllNotificationsReadAction}>
              <Button type="submit" variant="secondary" size="sm">{t("markAllRead")}</Button>
            </form>
          ) : null
        }
      />
      {items.length ? (
        <ul className="divide-y divide-sand-200 overflow-hidden rounded-lg border border-sand-300 bg-white">
          {items.map((n) => {
            const values = Object.fromEntries(Object.entries({ ...NOTIFICATION_PARAM_DEFAULTS, ...n.payload }).map(([k, v]) => [k, v ?? ""]));
            const text = tl(`types.${n.type}`, values);
            return (
              <li key={n.id} className={cn("flex gap-3 px-4 py-3.5", !n.readAt && "bg-ink-50/60")}>
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-clay-600")} aria-hidden />
                <div className="min-w-0 flex-1">
                  {n.href ? (
                    <Link href={n.href as never} className={cn("block", !n.readAt && "font-semibold")}>{text}</Link>
                  ) : (
                    <p className={cn(!n.readAt && "font-semibold")}>{text}</p>
                  )}
                  <RelativeTime value={n.createdAt} className="text-xs text-text-subtle" />
                  {!n.readAt ? <span className="sr-only"> · {t("unread")}</span> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={Bell} title={t("emptyTitle")} description={t("emptyBody")} />
      )}
    </>
  );
}

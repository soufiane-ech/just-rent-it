import { Bell, CalendarDays, Heart, Inbox, MessageSquare, ShieldCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { SideNav } from "@/components/dashboard/side-nav";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { countUnreadConversations } from "@/server/services/messaging";
import { countUnreadNotifications } from "@/server/services/notifications";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AccountLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const viewer = await requireViewer(locale as Locale, `/${locale}/account`);
  const [t, messages, notifications] = await Promise.all([
    getTranslations("account.nav"),
    countUnreadConversations(viewer),
    countUnreadNotifications(viewer.id),
  ]);
  return (
    <DashboardShell
      nav={
        <SideNav
          label={t("label")}
          items={[
            { href: "/account", label: t("overview"), icon: <UserRound />, exact: true },
            { href: "/account/requests", label: t("requests"), icon: <Inbox /> },
            { href: "/account/reservations", label: t("reservations"), icon: <CalendarDays /> },
            { href: "/account/messages", label: t("messages"), icon: <MessageSquare />, badge: messages },
            { href: "/account/favorites", label: t("favorites"), icon: <Heart /> },
            { href: "/account/notifications", label: t("notifications"), icon: <Bell />, badge: notifications },
            { href: "/account/security", label: t("security"), icon: <ShieldCheck /> },
          ]}
        />
      }
    >
      {children}
    </DashboardShell>
  );
}

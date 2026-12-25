import { BarChart3, CalendarDays, CalendarRange, CreditCard, Inbox, LayoutDashboard, MessageSquare, Package, Star, Store } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { SideNav, type SideNavItem } from "@/components/dashboard/side-nav";
import { BusinessStatusBanner } from "@/components/pro/status-banner";
import type { Locale } from "@/i18n/config";
import { getBusinessContext, requireViewer } from "@/server/auth/session";
import { countUnreadConversations } from "@/server/services/messaging";
import { countOpenRequests } from "@/server/services/requests";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ProLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const viewer = await requireViewer(locale as Locale, `/${locale}/pro`);
  const [t, ctx] = await Promise.all([getTranslations("pro.nav"), getBusinessContext()]);
  let items: SideNavItem[] = [{ href: "/pro/onboarding", label: t("onboarding"), icon: <Store /> }];
  if (ctx) {
    const [openRequests, unread] = await Promise.all([countOpenRequests(ctx.business.id), countUnreadConversations(viewer)]);
    items = [
      { href: "/pro", label: t("overview"), icon: <LayoutDashboard />, exact: true },
      { href: "/pro/products", label: t("products"), icon: <Package /> },
      { href: "/pro/requests", label: t("requests"), icon: <Inbox />, badge: openRequests },
      { href: "/pro/reservations", label: t("reservations"), icon: <CalendarDays /> },
      { href: "/pro/calendar", label: t("calendar"), icon: <CalendarRange /> },
      { href: "/pro/messages", label: t("messages"), icon: <MessageSquare />, badge: unread },
      { href: "/pro/reviews", label: t("reviews"), icon: <Star /> },
      { href: "/pro/analytics", label: t("analytics"), icon: <BarChart3 /> },
      { href: "/pro/profile", label: t("profile"), icon: <Store /> },
      { href: "/pro/subscription", label: t("subscription"), icon: <CreditCard /> },
    ];
  }
  return (
    <DashboardShell
      banner={ctx ? <BusinessStatusBanner status={ctx.business.status} reviewNote={ctx.business.reviewNote} /> : null}
      nav={
        <div>
          {ctx ? <p className="mb-3 hidden truncate px-3 text-xs font-bold uppercase tracking-wide text-text-subtle lg:block">{ctx.business.name}</p> : null}
          <SideNav label={t("label")} items={items} />
        </div>
      }
    >
      {children}
    </DashboardShell>
  );
}

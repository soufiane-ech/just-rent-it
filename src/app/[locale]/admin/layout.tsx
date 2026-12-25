import { CalendarX, FileClock, Flag, FolderTree, LayoutDashboard, MapPin, Package, Star, Store, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { SideNav } from "@/components/dashboard/side-nav";
import type { Locale } from "@/i18n/config";
import { requireAdminPage } from "@/server/auth/session";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Admin area: role=admin (from the DB) + 2FA required; non-admins get a 404. */
export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  await requireAdminPage(locale as Locale);
  const t = await getTranslations("admin.nav");
  return (
    <DashboardShell
      nav={
        <SideNav
          label={t("label")}
          items={[
            { href: "/admin", label: t("dashboard"), icon: <LayoutDashboard />, exact: true },
            { href: "/admin/businesses", label: t("businesses"), icon: <Store /> },
            { href: "/admin/products", label: t("products"), icon: <Package /> },
            { href: "/admin/reports", label: t("reports"), icon: <Flag /> },
            { href: "/admin/reviews", label: t("reviews"), icon: <Star /> },
            { href: "/admin/users", label: t("users"), icon: <Users /> },
            { href: "/admin/reservations", label: t("reservations"), icon: <CalendarX /> },
            { href: "/admin/categories", label: t("categories"), icon: <FolderTree /> },
            { href: "/admin/cities", label: t("cities"), icon: <MapPin /> },
            { href: "/admin/subscriptions", label: t("subscriptions"), icon: <Wallet /> },
            { href: "/admin/audit", label: t("audit"), icon: <FileClock /> },
          ]}
        />
      }
    >
      {children}
    </DashboardShell>
  );
}

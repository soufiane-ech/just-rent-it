import { Bell, Heart, MessageSquare } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { getViewer, loadBusinessForUser } from "@/server/auth/session";
import { countUnreadConversations } from "@/server/services/messaging";
import { countUnreadNotifications } from "@/server/services/notifications";
import { Logo } from "../brand/logo";
import { ButtonLink } from "../ui/button";
import { AccountMenu } from "./account-menu";
import { LanguageSwitcher } from "./language-switcher";
import { MobileNav, type NavLink } from "./mobile-nav";
import { HeaderSearch } from "./header-search";

function CountBadge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-clay-600 px-1 text-[0.7rem] font-bold text-white" aria-hidden>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export async function SiteHeader({ showSearch = true }: { showSearch?: boolean }) {
  const t = await getTranslations("nav");
  const viewer = await getViewer();
  const [unreadMessages, unreadNotifications, membership] = viewer
    ? await Promise.all([countUnreadConversations(viewer), countUnreadNotifications(viewer.id), loadBusinessForUser(viewer.id)])
    : [0, 0, null];
  const isProfessional = Boolean(viewer && (viewer.accountType === "professional" || membership));
  const messagesHref = membership ? "/pro/messages" : "/account/messages";

  const mobileLinks: NavLink[] = [
    { href: "/search", label: t("explore") },
    { href: "/categories", label: t("categories") },
    ...(viewer
      ? [
          { href: messagesHref, label: t("messages"), badge: unreadMessages },
          { href: "/account/notifications", label: t("notifications"), badge: unreadNotifications },
          { href: "/account/favorites", label: t("favorites") },
          { href: "/account", label: t("myAccount") },
          ...(isProfessional ? [{ href: "/pro", label: t("proDashboard") }] : []),
          ...(viewer.role === "admin" ? [{ href: "/admin", label: t("admin") }] : []),
        ]
      : [
          { href: "/auth/sign-in", label: t("signIn") },
          { href: "/auth/sign-up", label: t("signUp") },
          { href: "/for-businesses", label: t("listEquipment") },
        ]),
    { href: "/how-it-works", label: t("howItWorks") },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-sand-300 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="container-page flex h-16 items-center gap-3">
        <Link href="/" className="shrink-0 rounded-md" aria-label={t("home")}>
          <Logo />
        </Link>
        <nav aria-label={t("primary")} className="ms-4 hidden items-center gap-1 md:flex">
          <Link href="/search" className="rounded-md px-3 py-2 text-sm font-semibold text-text hover:bg-sand-200">{t("explore")}</Link>
          <Link href="/categories" className="rounded-md px-3 py-2 text-sm font-semibold text-text hover:bg-sand-200">{t("categories")}</Link>
        </nav>
        {showSearch ? (
          <div className="mx-auto hidden w-full max-w-md lg:block">
            <Suspense>
              <HeaderSearch />
            </Suspense>
          </div>
        ) : (
          <div className="flex-1" />
        )}
        <div className="ms-auto flex items-center gap-1">
          <Suspense>
            <LanguageSwitcher className="hidden sm:inline-flex" />
          </Suspense>
          {viewer ? (
            <>
              <Link href="/account/favorites" className="relative hidden h-10 w-10 place-items-center rounded-md hover:bg-sand-200 sm:grid" aria-label={t("favorites")}>
                <Heart className="h-5 w-5" aria-hidden />
              </Link>
              <Link href={messagesHref as never} className="relative grid h-10 w-10 place-items-center rounded-md hover:bg-sand-200" aria-label={t("messagesWithCount", { count: unreadMessages })}>
                <MessageSquare className="h-5 w-5" aria-hidden />
                <CountBadge n={unreadMessages} />
              </Link>
              <Link href="/account/notifications" className="relative grid h-10 w-10 place-items-center rounded-md hover:bg-sand-200" aria-label={t("notificationsWithCount", { count: unreadNotifications })}>
                <Bell className="h-5 w-5" aria-hidden />
                <CountBadge n={unreadNotifications} />
              </Link>
              <div className="hidden md:block">
                <AccountMenu name={viewer.name} isProfessional={isProfessional} isAdmin={viewer.role === "admin"} />
              </div>
            </>
          ) : (
            <div className="hidden items-center gap-1 md:flex">
              <ButtonLink href="/for-businesses" variant="ghost" size="sm">{t("listEquipment")}</ButtonLink>
              <ButtonLink href="/auth/sign-in" variant="secondary" size="sm">{t("signIn")}</ButtonLink>
            </div>
          )}
          <MobileNav links={mobileLinks} />
        </div>
      </div>
    </header>
  );
}

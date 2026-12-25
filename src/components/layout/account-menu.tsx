"use client";

import { ChevronDown, LayoutDashboard, LogOut, Shield, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { Link } from "@/i18n/navigation";
import { signOutAction } from "@/app/[locale]/auth/actions";

export function AccountMenu({ name, isProfessional, isAdmin }: { name: string; isProfessional: boolean; isAdmin: boolean }) {
  const t = useTranslations("nav");
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const item = "flex items-center gap-2.5 rounded px-3 py-2 text-sm outline-none data-[highlighted]:bg-ink-50";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="inline-flex h-10 items-center gap-2 rounded-md ps-1 pe-2 hover:bg-sand-200" aria-label={t("accountMenu")}>
        <span className="grid h-8 w-8 place-items-center rounded-full bg-ink-800 text-sm font-bold text-white" aria-hidden>
          {initial}
        </span>
        <span className="hidden max-w-32 truncate text-sm font-semibold lg:inline">{name}</span>
        <ChevronDown className="h-4 w-4 text-text-muted" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-56 rounded-md border border-sand-300 bg-white p-1 shadow-raised">
          <DropdownMenu.Item asChild>
            <Link href="/account" className={item}>
              <User className="h-4 w-4 text-text-muted" aria-hidden />
              {t("myAccount")}
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/account/requests" className={item}>{t("myRequests")}</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/account/reservations" className={item}>{t("myReservations")}</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/account/favorites" className={item}>{t("favorites")}</Link>
          </DropdownMenu.Item>
          {isProfessional ? (
            <>
              <DropdownMenu.Separator className="my-1 h-px bg-sand-200" />
              <DropdownMenu.Item asChild>
                <Link href="/pro" className={item}>
                  <LayoutDashboard className="h-4 w-4 text-text-muted" aria-hidden />
                  {t("proDashboard")}
                </Link>
              </DropdownMenu.Item>
            </>
          ) : null}
          {isAdmin ? (
            <DropdownMenu.Item asChild>
              <Link href="/admin" className={item}>
                <Shield className="h-4 w-4 text-text-muted" aria-hidden />
                {t("admin")}
              </Link>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Separator className="my-1 h-px bg-sand-200" />
          <form action={signOutAction}>
            <button type="submit" className={`${item} w-full text-start text-danger-700 hover:bg-danger-50`}>
              <LogOut className="h-4 w-4" aria-hidden />
              {t("signOut")}
            </button>
          </form>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

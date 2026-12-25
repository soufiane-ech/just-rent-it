"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { Logo } from "../brand/logo";

export type NavLink = { href: string; label: string; badge?: number };

export function MobileNav({ links }: { links: NavLink[] }) {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-sand-200 md:hidden" aria-label={t("openMenu")}>
        <Menu className="h-5 w-5" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink-950/40" />
        <Dialog.Content className="fixed inset-y-0 end-0 z-50 flex w-[min(22rem,88vw)] flex-col bg-white shadow-raised focus:outline-none">
          <div className="flex h-16 items-center justify-between border-b border-sand-200 px-4">
            <Logo />
            <Dialog.Close className="inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-sand-200" aria-label={t("closeMenu")}>
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Title className="sr-only">{t("menu")}</Dialog.Title>
          <Dialog.Description className="sr-only">{t("menuDescription")}</Dialog.Description>
          <nav className="flex-1 overflow-y-auto p-2">
            <ul>
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href as never} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-md px-3 py-3 text-base font-medium hover:bg-ink-50">
                    {l.label}
                    {l.badge ? <span className="rounded-full bg-clay-600 px-2 py-0.5 text-xs font-bold text-white">{l.badge}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

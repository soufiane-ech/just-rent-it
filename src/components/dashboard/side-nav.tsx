"use client";

import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export type SideNavItem = { href: string; label: string; /** Pre-rendered icon element: component references cannot cross the server/client boundary. */
  icon: ReactNode; badge?: number; exact?: boolean };

/** Dashboard navigation: vertical on desktop, horizontally scrollable tabs on mobile. */
export function SideNav({ items, label }: { items: SideNavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
      <ul className="flex gap-1 lg:flex-col">
        {items.map(({ href, label: text, icon, badge, exact }) => {
          const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href as never}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium",
                  active ? "bg-ink-800 text-white" : "text-text hover:bg-sand-200",
                )}
              >
                <span className="grid h-4 w-4 shrink-0 place-items-center [&>svg]:h-4 [&>svg]:w-4" aria-hidden>
                  {icon}
                </span>
                <span className="flex-1">{text}</span>
                {badge ? (
                  <span className={cn("rounded-full px-1.5 text-xs font-bold", active ? "bg-white text-ink-800" : "bg-clay-600 text-white")}>{badge}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

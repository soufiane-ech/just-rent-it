import type { ReactNode } from "react";
import { SiteHeader } from "../layout/site-header";

export function DashboardShell({ nav, children, banner }: { nav: ReactNode; children: ReactNode; banner?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader showSearch={false} />
      {banner}
      <div className="container-page grid flex-1 gap-6 py-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:py-10">
        <aside className="lg:sticky lg:top-24 lg:self-start">{nav}</aside>
        <main id="main" tabIndex={-1} className="min-w-0 pb-16">
          {children}
        </main>
      </div>
    </div>
  );
}

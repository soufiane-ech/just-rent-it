import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-sand-100">
      <header className="container-page flex h-16 items-center justify-between">
        <Link href="/" className="rounded-md">
          <Logo />
        </Link>
        <Suspense>
          <LanguageSwitcher />
        </Suspense>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:pt-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

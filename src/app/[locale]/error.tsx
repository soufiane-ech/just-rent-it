"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/ui/button";

/** Generic error boundary: never shows stack traces or internal details. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errorsPage");
  return (
    <main id="main" className="grid min-h-[60vh] place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <TriangleAlert className="mx-auto h-12 w-12 text-warning-700" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold">{t("errorTitle")}</h1>
        <p className="mt-2 text-text-muted">{t("errorBody")}</p>
        {error.digest ? <p className="mt-2 font-mono text-xs text-text-subtle" dir="ltr">ref: {error.digest}</p> : null}
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={reset}>
            <RotateCcw className="h-4 w-4" aria-hidden />
            {t("retry")}
          </Button>
          <ButtonLink href="/" variant="secondary">{t("home")}</ButtonLink>
        </div>
      </div>
    </main>
  );
}

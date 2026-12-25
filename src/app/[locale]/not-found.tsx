import { Compass } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errorsPage");
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-sand-100 px-4">
      <div className="max-w-md text-center">
        <Link href="/" className="inline-block"><Logo /></Link>
        <Compass className="mx-auto mt-10 h-12 w-12 text-clay-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold">{t("notFoundTitle")}</h1>
        <p className="mt-2 text-text-muted">{t("notFoundBody")}</p>
        <div className="mt-6 flex justify-center gap-3">
          <ButtonLink href="/">{t("home")}</ButtonLink>
          <ButtonLink href="/search" variant="secondary">{t("explore")}</ButtonLink>
        </div>
      </div>
    </main>
  );
}

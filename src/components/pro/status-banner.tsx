import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/** Explains what the business can / cannot do in its current verification status. */
export async function BusinessStatusBanner({ status, reviewNote }: { status: string; reviewNote: string | null }) {
  if (status === "approved") return null;
  const t = await getTranslations("pro.statusBanner");
  const tone =
    status === "rejected" || status === "suspended"
      ? "border-danger-700/25 bg-danger-50"
      : status === "draft"
        ? "border-warning-700/25 bg-warning-50"
        : "border-info-700/25 bg-info-50";
  return (
    <div className={cn("border-b", tone)} role="status">
      <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <p>
          <strong>{t(`${status}.title` as never)}</strong> — {t(`${status}.body` as never)}
          {reviewNote && (status === "rejected" || status === "suspended") ? <span className="block text-text-muted">{t("note")}: {reviewNote}</span> : null}
        </p>
        {status === "draft" || status === "rejected" ? (
          <Link href="/pro/onboarding" className="font-semibold text-ink-700 underline underline-offset-4">{t("complete")}</Link>
        ) : null}
      </div>
    </div>
  );
}

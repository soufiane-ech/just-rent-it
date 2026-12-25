import { getLocale, getTranslations } from "next-intl/server";
import { googleSignInAction } from "@/app/[locale]/auth/actions";
import { isGoogleAuthEnabled } from "@/server/auth/auth";

/** Rendered only when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are configured. */
export async function GoogleButton({ next }: { next?: string }) {
  if (!isGoogleAuthEnabled) return null;
  const t = await getTranslations("auth");
  const locale = await getLocale();
  return (
    <>
      <form action={googleSignInAction}>
        <input type="hidden" name="locale" value={locale} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <button type="submit" className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-md border border-sand-400 bg-white text-[0.95rem] font-semibold hover:bg-sand-100">
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
            <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
            <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" />
            <path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
            <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
          </svg>
          {t("continueWithGoogle")}
        </button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs uppercase text-text-subtle">
        <span className="h-px flex-1 bg-sand-300" />
        {t("or")}
        <span className="h-px flex-1 bg-sand-300" />
      </div>
    </>
  );
}

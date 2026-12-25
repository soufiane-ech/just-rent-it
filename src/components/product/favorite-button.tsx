"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { toggleFavoriteAction } from "@/app/[locale]/(site)/actions";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * Favourite toggle. Positioning comes from the caller (`className`): the base classes must not
 * set `position`, otherwise it would override the caller's `absolute` (cn() does not dedupe).
 * Guests are sent to sign-in; the server is authoritative for the final state. */
export function FavoriteButton({ productId, initial, className }: { productId: string; initial: boolean; className?: string }) {
  const t = useTranslations("favorites");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(initial);
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={optimistic ? t("remove") : t("add")}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const res = await toggleFavoriteAction(productId);
          if (!res.ok && res.error === "unauthenticated") {
            router.push({ pathname: "/auth/sign-in", query: { next: window.location.pathname } });
            return;
          }
          router.refresh();
        })
      }
      className={cn(
        "z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/95 shadow-card transition hover:scale-105 disabled:opacity-70",
        className,
      )}
    >
      <Heart className={cn("h-[1.1rem] w-[1.1rem]", optimistic ? "fill-clay-600 text-clay-600" : "text-text")} aria-hidden />
    </button>
  );
}

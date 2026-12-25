"use client";

import { useTranslations } from "next-intl";
import { transitionProductAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";

const ORDER = ["pending_review", "published", "unpublished", "draft", "archived"] as const;

/** Buttons for the status changes the state machine allows the business to make. */
export function ProductTransitions({ id, targets }: { id: string; targets: string[] }) {
  const t = useTranslations("pro.productActions");
  const router = useRouter();
  const sorted = ORDER.filter((o) => targets.includes(o));
  if (!sorted.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {sorted.map((to) => (
        <ActionForm
          key={to}
          action={transitionProductAction}
          onSuccess={() => router.refresh()}
          onSubmitCapture={(e) => {
            if (to === "archived" && !window.confirm(t("archiveConfirm"))) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={to} />
          <SubmitButton variant={to === "published" || to === "pending_review" ? "primary" : to === "archived" ? "danger" : "secondary"} size="sm">
            {t(to)}
          </SubmitButton>
        </ActionForm>
      ))}
    </div>
  );
}

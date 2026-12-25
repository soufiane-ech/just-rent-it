"use client";

import { useTranslations } from "next-intl";
import { respondToReviewAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextAreaField } from "../ui/fields";

export function ReviewResponseForm({ reviewId }: { reviewId: string }) {
  const t = useTranslations("pro.reviews");
  const router = useRouter();
  return (
    <ActionForm action={respondToReviewAction} onSuccess={() => router.refresh()} className="mt-3 grid gap-2">
      <input type="hidden" name="reviewId" value={reviewId} />
      <TextAreaField label={t("response")} name="response" rows={3} required maxLength={1500} hint={t("responseHint")} />
      <div>
        <SubmitButton size="sm" variant="secondary">{t("publishResponse")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

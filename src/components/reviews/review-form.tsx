"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createReviewAction } from "@/app/[locale]/account/actions";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ActionForm, SubmitButton, useFieldError } from "../ui/action-form";
import { TextAreaField } from "../ui/fields";

function StarInput() {
  const t = useTranslations("reviews");
  const [value, setValue] = useState(0);
  const error = useFieldError("rating");
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{t("yourRating")}</legend>
      <div className="flex gap-1" dir="ltr">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink-700">
            <input type="radio" name="rating" value={n} className="sr-only" checked={value === n} onChange={() => setValue(n)} aria-label={t("outOfFive", { value: n })} />
            <Star className={cn("h-8 w-8", n <= value ? "fill-clay-500 text-clay-500" : "text-sand-400")} aria-hidden />
          </label>
        ))}
      </div>
      {error ? <p className="mt-1 text-sm font-medium text-danger-700">{t("ratingRequired")}</p> : null}
    </fieldset>
  );
}

export function ReviewForm({ reservationId }: { reservationId: string }) {
  const t = useTranslations("reviews");
  const router = useRouter();
  return (
    <ActionForm action={createReviewAction} onSuccess={() => router.refresh()} className="grid gap-4">
      <input type="hidden" name="reservationId" value={reservationId} />
      <StarInput />
      <TextAreaField label={t("yourReview")} name="body" rows={4} maxLength={2000} optionalLabel={t("optional")} hint={t("reviewHint")} />
      <div>
        <SubmitButton>{t("publish")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

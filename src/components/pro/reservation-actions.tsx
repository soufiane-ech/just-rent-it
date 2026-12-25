"use client";

import { useTranslations } from "next-intl";
import { reservationAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextAreaField } from "../ui/fields";

export function ReservationActions({ id, status }: { id: string; status: string }) {
  const t = useTranslations("pro.reservations");
  const router = useRouter();
  return (
    <div className="grid gap-4">
      {status === "confirmed" ? (
        <ActionForm action={reservationAction} onSuccess={() => router.refresh()}>
          <input type="hidden" name="reservationId" value={id} />
          <SubmitButton name="action" value="handover">{t("handover")}</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "confirmed" || status === "in_progress" ? (
        <ActionForm action={reservationAction} onSuccess={() => router.refresh()}>
          <input type="hidden" name="reservationId" value={id} />
          <SubmitButton name="action" value="return" variant={status === "in_progress" ? "primary" : "secondary"}>{t("return")}</SubmitButton>
        </ActionForm>
      ) : null}
      {status === "confirmed" ? (
        <ActionForm
          action={reservationAction}
          onSuccess={() => router.refresh()}
          className="grid gap-2 border-t border-sand-200 pt-4"
          onSubmitCapture={(e) => {
            if (!window.confirm(t("cancelConfirm"))) e.preventDefault();
          }}
        >
          <input type="hidden" name="reservationId" value={id} />
          <TextAreaField label={t("cancelReason")} name="reason" rows={2} maxLength={500} required />
          <div>
            <SubmitButton name="action" value="cancel" variant="danger">{t("cancel")}</SubmitButton>
          </div>
        </ActionForm>
      ) : null}
    </div>
  );
}

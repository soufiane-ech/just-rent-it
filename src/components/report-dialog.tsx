"use client";

import { Flag, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { reportAction } from "@/app/[locale]/(site)/actions";
import { ActionForm, SubmitButton } from "./ui/action-form";
import { SelectField, TextAreaField } from "./ui/fields";

const REASONS = ["fraud", "inappropriate", "spam", "misleading", "harassment", "safety", "other"] as const;

export function ReportDialog({ targetType, targetId, label }: { targetType: "product" | "business" | "review" | "conversation" | "user"; targetId: string; label?: string }) {
  const t = useTranslations("report");
  const [done, setDone] = useState(false);
  return (
    <Dialog.Root onOpenChange={(o) => !o && setDone(false)}>
      <Dialog.Trigger className="inline-flex items-center gap-1.5 text-sm text-text-muted underline-offset-4 hover:text-danger-700 hover:underline">
        <Flag className="h-4 w-4" aria-hidden />
        {label ?? t("open")}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink-950/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(32rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-raised focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-bold">{t("title")}</Dialog.Title>
            <Dialog.Close className="-m-2 rounded-md p-2 hover:bg-sand-200" aria-label={t("close")}>
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-sm text-text-muted">{t("description")}</Dialog.Description>
          {done ? (
            <p role="status" className="mt-6 rounded-md bg-leaf-100 p-4 text-sm font-medium text-leaf-700">{t("thanks")}</p>
          ) : (
            <ActionForm action={reportAction} onSuccess={() => setDone(true)} showSuccess={false} className="mt-5 grid gap-4">
              <input type="hidden" name="targetType" value={targetType} />
              <input type="hidden" name="targetId" value={targetId} />
              <SelectField label={t("reason")} name="reason" required defaultValue="">
                <option value="" disabled>{t("chooseReason")}</option>
                {REASONS.map((r) => (
                  <option key={r} value={r}>{t(`reasons.${r}`)}</option>
                ))}
              </SelectField>
              <TextAreaField label={t("details")} name="details" rows={4} maxLength={1500} optionalLabel={t("optional")} />
              <SubmitButton variant="danger">{t("submit")}</SubmitButton>
            </ActionForm>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

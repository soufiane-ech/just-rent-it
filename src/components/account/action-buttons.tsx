"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import type { ButtonVariant } from "../ui/button";
import { TextAreaField } from "../ui/fields";

type Action = (s: ActionState, f: FormData) => Promise<ActionState>;

/** One-click (confirmed) action on a record, e.g. cancel / accept / decline. */
export function RecordAction({
  action,
  id,
  label,
  variant = "secondary",
  confirm,
  withReason,
  reasonLabel,
  extra,
}: {
  action: Action;
  id: string;
  label: string;
  variant?: ButtonVariant;
  confirm?: string;
  withReason?: boolean;
  reasonLabel?: string;
  extra?: ReactNode;
}) {
  const router = useRouter();
  const t = useTranslations("common");
  return (
    <ActionForm
      action={action}
      onSuccess={() => router.refresh()}
      className="grid gap-3"
      onSubmitCapture={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      {extra}
      {withReason ? <TextAreaField label={reasonLabel ?? t("reason")} name="reason" rows={2} maxLength={500} optionalLabel={t("optional")} /> : null}
      <div>
        <SubmitButton variant={variant}>{label}</SubmitButton>
      </div>
    </ActionForm>
  );
}

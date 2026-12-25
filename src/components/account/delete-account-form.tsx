"use client";

import { useTranslations } from "next-intl";
import { deleteAccountAction } from "@/app/[locale]/account/actions";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextField } from "../ui/fields";

export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("account.delete");
  return (
    <ActionForm action={deleteAccountAction} className="grid max-w-md gap-4">
      {hasPassword ? (
        <TextField label={t("password")} name="password" type="password" autoComplete="current-password" required />
      ) : (
        <p className="text-sm text-text-muted">{t("recentSignIn")}</p>
      )}
      <TextField label={t("confirmLabel", { word: t("confirmWord") })} name="confirm" required autoComplete="off" />
      <div>
        <SubmitButton variant="danger">{t("submit")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

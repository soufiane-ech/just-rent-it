"use client";

import { useTranslations } from "next-intl";
import { revokeOtherSessionsAction } from "@/app/[locale]/auth/actions";
import { ActionForm, SubmitButton } from "../ui/action-form";

export function RevokeSessionsButton() {
  const t = useTranslations("account.security");
  return (
    <ActionForm action={revokeOtherSessionsAction}>
      <SubmitButton variant="secondary">{t("revokeOthers")}</SubmitButton>
    </ActionForm>
  );
}

"use client";

import { MessageSquare, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { contactBusinessAction } from "@/app/[locale]/(site)/actions";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { buttonClass } from "../ui/button";
import { TextAreaField } from "../ui/fields";

export function ContactBusinessDialog({ businessId, productId, businessName }: { businessId: string; productId?: string; businessName: string }) {
  const t = useTranslations("product");
  return (
    <Dialog.Root>
      <Dialog.Trigger className={buttonClass("secondary", "md", "w-full")}>
        <MessageSquare className="h-4 w-4" aria-hidden />
        {t("messageBusiness")}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink-950/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(32rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-raised focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-bold">{t("messageTitle", { name: businessName })}</Dialog.Title>
            <Dialog.Close className="-m-2 rounded-md p-2 hover:bg-sand-200" aria-label={t("close")}>
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-sm text-text-muted">{t("messageHint")}</Dialog.Description>
          <ActionForm action={contactBusinessAction} className="mt-5 grid gap-4">
            <input type="hidden" name="businessId" value={businessId} />
            {productId ? <input type="hidden" name="productId" value={productId} /> : null}
            <TextAreaField label={t("yourMessage")} name="body" rows={5} required maxLength={4000} />
            <SubmitButton>{t("send")}</SubmitButton>
          </ActionForm>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

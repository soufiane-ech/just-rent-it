"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { sendMessageAction } from "@/app/[locale]/account/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { TextAreaField } from "../ui/fields";

export function Composer({ conversationId }: { conversationId: string }) {
  const t = useTranslations("messages");
  const router = useRouter();
  return (
    <ActionForm action={sendMessageAction} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <TextAreaField label={t("reply")} name="body" rows={3} required maxLength={4000} placeholder={t("placeholder")} hint={t("privacyHint")} />
      <div className="flex justify-end">
        <SubmitButton>
          <Send className="rtl-flip h-4 w-4" aria-hidden />
          {t("send")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Refreshes server data periodically while the tab is visible (lightweight "live" updates). */
export function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

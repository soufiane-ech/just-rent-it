import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConversationList } from "@/components/messaging/conversation-list";
import { PageHeader } from "@/components/ui/card";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { listConversations } from "@/server/services/messaging";

export default async function CustomerMessagesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireViewer(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("messages"), listConversations(viewer, "customer")]);
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <ConversationList items={items} basePath="/account/messages" />
    </>
  );
}

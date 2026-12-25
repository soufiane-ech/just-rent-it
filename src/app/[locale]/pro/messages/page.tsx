import { getTranslations, setRequestLocale } from "next-intl/server";
import { ConversationList } from "@/components/messaging/conversation-list";
import { PageHeader } from "@/components/ui/card";
import type { Locale } from "@/i18n/config";
import { requireBusinessPage } from "@/server/auth/session";
import { listConversations } from "@/server/services/messaging";

export default async function ProMessagesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const [t, items] = await Promise.all([getTranslations("messages"), listConversations(ctx.viewer, "business", ctx.business.id)]);
  return (
    <>
      <PageHeader title={t("title")} description={t("proSubtitle")} />
      <ConversationList items={items} basePath="/pro/messages" />
    </>
  );
}

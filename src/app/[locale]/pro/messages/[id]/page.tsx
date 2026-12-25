import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ConversationPage } from "@/components/messaging/conversation-page";
import type { Locale } from "@/i18n/config";
import { requireBusinessPage } from "@/server/auth/session";
import { uuidSchema } from "@/server/validation";

export default async function ProConversationPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireBusinessPage(locale as Locale);
  return <ConversationPage viewer={ctx.viewer} id={id} side="business" backHref="/pro/messages" requestHrefBase="/pro/requests" />;
}

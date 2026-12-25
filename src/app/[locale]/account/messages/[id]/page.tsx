import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ConversationPage } from "@/components/messaging/conversation-page";
import type { Locale } from "@/i18n/config";
import { requireViewer } from "@/server/auth/session";
import { uuidSchema } from "@/server/validation";

export default async function CustomerConversationPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const viewer = await requireViewer(locale as Locale);
  return <ConversationPage viewer={viewer} id={id} side="customer" backHref="/account/messages" requestHrefBase="/account/requests" />;
}

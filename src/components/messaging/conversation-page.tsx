import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Viewer } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { getConversation } from "@/server/services/messaging";
import { ReportDialog } from "../report-dialog";
import { Notice } from "../ui/notice";
import { AutoRefresh, Composer } from "./composer";
import { Thread } from "./thread";

/** Conversation view shared by customers and business members (access enforced by RLS). */
export async function ConversationPage({ viewer, id, side, backHref, requestHrefBase }: { viewer: Viewer; id: string; side: "customer" | "business"; backHref: string; requestHrefBase: string }) {
  const t = await getTranslations("messages");
  const convo = await getConversation(viewer, id).catch((err) => {
    if (err instanceof AppError) return null;
    throw err;
  });
  if (!convo || convo.side !== side) notFound();
  const counterpart = side === "customer" ? convo.meta.businessName : (convo.meta.customerName ?? t("deletedUser"));
  return (
    <div className="grid gap-4">
      <AutoRefresh />
      <div>
        <Link href={backHref as never} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700">
          <ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />
          {t("backToList")}
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold">{counterpart}</h1>
            <p className="text-sm text-text-muted">
              {convo.meta.productTitle && convo.meta.productSlug ? (
                <Link href={`/products/${convo.meta.productSlug}`} className="underline">{convo.meta.productTitle}</Link>
              ) : null}
              {convo.meta.requestId && convo.meta.requestReference ? (
                <>
                  {convo.meta.productTitle ? " · " : null}
                  <Link href={`${requestHrefBase}/${convo.meta.requestId}` as never} className="underline" dir="ltr">{convo.meta.requestReference}</Link>
                </>
              ) : null}
            </p>
          </div>
          <ReportDialog targetType="conversation" targetId={convo.id} label={t("report")} />
        </div>
      </div>
      <div className="rounded-lg border border-sand-300 bg-sand-100 p-3 sm:p-5">
        <Thread messages={convo.messages} counterpartName={counterpart} />
      </div>
      {convo.canReply ? <Composer conversationId={convo.id} /> : <Notice tone="info">{t("readOnly")}</Notice>}
    </div>
  );
}

import { MessageSquare } from "lucide-react";
import { loose } from "@/lib/i18n-loose";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ConversationSummary } from "@/server/services/messaging";
import { EmptyState } from "../ui/empty-state";
import { RelativeTime } from "../ui/date-range";

export function ConversationList({ items, basePath }: { items: ConversationSummary[]; basePath: string }) {
  const t = useTranslations("messages");
  if (!items.length) return <EmptyState icon={MessageSquare} title={t("emptyTitle")} description={t("emptyBody")} />;
  return (
    <ul className="divide-y divide-sand-200 overflow-hidden rounded-lg border border-sand-300 bg-white">
      {items.map((c) => {
        let preview = t("noMessages");
        if (c.lastMessage && c.lastMessageKind === "system") {
          const [code, reference] = c.lastMessage.split("|");
          preview = loose(t)(`system.${code}`, { reference: reference ?? "" });
        } else if (c.lastMessage) preview = c.lastMessage;
        else if (c.lastMessageKind) preview = t("hiddenByModeration");
        return (
          <li key={c.id}>
            <Link href={`${basePath}/${c.id}` as never} className="flex gap-3 px-4 py-3.5 hover:bg-sand-100">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-50 font-bold text-ink-800" aria-hidden>
                {c.counterpartName.charAt(0) || "?"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={c.unread ? "truncate font-bold" : "truncate font-semibold"}>{c.counterpartName || t("deletedUser")}</span>
                  <RelativeTime value={c.lastMessageAt} className="shrink-0 text-xs text-text-subtle" />
                </span>
                {c.productTitle || c.requestReference ? (
                  <span className="block truncate text-xs text-text-muted">
                    {[c.productTitle, c.requestReference].filter(Boolean).join(" · ")}
                  </span>
                ) : null}
                <span className={c.unread ? "mt-0.5 block truncate text-sm text-text" : "mt-0.5 block truncate text-sm text-text-muted"}>{preview}</span>
              </span>
              {c.unread ? (
                <span className="self-center rounded-full bg-clay-600 px-2 py-0.5 text-xs font-bold text-white">
                  {c.unread}
                  <span className="sr-only"> {t("unread")}</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

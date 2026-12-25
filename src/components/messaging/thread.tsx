import { EyeOff, Info } from "lucide-react";
import { loose } from "@/lib/i18n-loose";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export type ThreadMessage = { id: string; kind: "user" | "system"; body: string; hidden: boolean; createdAt: Date; mine: boolean };

/** Message list. System messages are stored as `code|reference` and rendered localised. */
export function Thread({ messages, counterpartName }: { messages: ThreadMessage[]; counterpartName: string }) {
  const t = useTranslations("messages");
  const format = useFormatter();
  if (!messages.length) return <p className="py-8 text-center text-sm text-text-muted">{t("noMessages")}</p>;
  return (
    <ol className="grid gap-3" aria-label={t("thread")}>
      {messages.map((m) => {
        const time = format.dateTime(m.createdAt, { dateStyle: "short", timeStyle: "short" });
        if (m.kind === "system") {
          const [code, reference] = m.body.split("|");
          return (
            <li key={m.id} className="flex justify-center">
              <p className="inline-flex max-w-lg items-start gap-2 rounded-md bg-sand-200 px-3 py-2 text-xs text-text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>
                  {loose(t)(`system.${code}`, { reference: reference ?? "" })} · {time}
                </span>
              </p>
            </li>
          );
        }
        return (
          <li key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-lg px-4 py-2.5 sm:max-w-[70%]", m.mine ? "rounded-ee-sm bg-ink-800 text-white" : "rounded-es-sm border border-sand-300 bg-white")}>
              <p className="sr-only">{m.mine ? t("you") : counterpartName}</p>
              {m.hidden ? (
                <p className="inline-flex items-center gap-1.5 text-sm italic opacity-80">
                  <EyeOff className="h-4 w-4" aria-hidden />
                  {t("hiddenByModeration")}
                </p>
              ) : (
                <p className="whitespace-pre-line break-words text-sm leading-relaxed">{m.body}</p>
              )}
              <p className={cn("mt-1 text-[0.7rem]", m.mine ? "text-white/70" : "text-text-subtle")}>{time}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

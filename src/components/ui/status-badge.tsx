import { Ban, CheckCircle2, CircleDashed, Clock, FileEdit, Hourglass, PauseCircle, Send, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

type Kind = "request" | "quote" | "reservation" | "product" | "business" | "report" | "review" | "subscription";
type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

const toneByStatus: Record<string, Tone> = {
  draft: "neutral",
  submitted: "info",
  under_review: "info",
  pending_review: "info",
  pending: "warning",
  info_requested: "warning",
  quoted: "info",
  sent: "info",
  open: "warning",
  in_review: "info",
  approved: "success",
  published: "success",
  confirmed: "success",
  accepted: "success",
  in_progress: "info",
  completed: "muted",
  resolved: "success",
  complimentary: "success",
  active: "success",
  trialing: "info",
  rejected: "danger",
  declined: "danger",
  cancelled: "muted",
  expired: "muted",
  withdrawn: "muted",
  dismissed: "muted",
  unpublished: "neutral",
  archived: "muted",
  hidden: "danger",
  suspended: "danger",
  past_due: "warning",
};

const toneClass: Record<Tone, string> = {
  neutral: "bg-sand-200 text-text",
  info: "bg-info-50 text-info-700",
  success: "bg-leaf-100 text-leaf-700",
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  muted: "bg-sand-200 text-text-muted",
};

const iconByTone = { neutral: FileEdit, info: Send, success: CheckCircle2, warning: Clock, danger: XCircle, muted: CircleDashed } as const;
const iconOverrides: Record<string, typeof Clock> = { suspended: Ban, expired: Hourglass, unpublished: PauseCircle };

/** Status chip with icon AND text (never colour alone). */
export function StatusBadge({ kind, status, className }: { kind: Kind; status: string; className?: string }) {
  const t = useTranslations("status");
  const tone = toneByStatus[status] ?? "neutral";
  const Icon = iconOverrides[status] ?? iconByTone[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", toneClass[tone], className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`${kind}.${status}` as never)}
    </span>
  );
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full bg-sand-200 px-2.5 py-0.5 text-xs font-medium text-text", className)}>{children}</span>;
}
